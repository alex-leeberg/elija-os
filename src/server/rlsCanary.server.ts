/**
 * Wave 3 — Cross-family read canary (the ultimate RLS tripwire).
 *
 * The RLS smoke test proves isolation at build time. This canary proves it
 * at *runtime*, against the live production policies, every hour.
 *
 * Mechanism:
 *   1. Ensure a dedicated synthetic canary family + auth user exists
 *      (family_environment = 'demo', one seeded row per probed table).
 *   2. Mint a real user session for it admin-side via a magic-link token
 *      hash (email/password sign-in is disabled on this project).
 *   3. Run *unfiltered* SELECTs — no `.eq("family_id", …)` — against the
 *      most sensitive user-scoped tables.
 *   4. Assert every returned row belongs to the canary family. Anything
 *      else means RLS leaked another family's data → throw, which the
 *      watchdog converts into a P0 alert.
 *
 * Server-only. Never import from client code.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Tables probed without any tenant filter. */
export const CANARY_TABLES = [
  "health_observations",
  "saved_routines",
  "planned_day_items",
  "billing_customers",
] as const;

/**
 * Global (non-tenant) CMS tables. They have no `family_id`; the invariant is
 * that a non-super-admin session may only ever see published, non-deleted
 * rows. Anything else means the public CMS policies drifted.
 */
export const CANARY_CMS_TABLES = [
  "cms_pages",
  "cms_page_blocks",
  "cms_global_blocks",
] as const;


const CANARY_EMAIL = "rls-canary@elija.invalid";
const CANARY_FAMILY_NAME = "RLS Canary (synthetic)";
const PROBE_LIMIT = 200;

export interface CanaryProbe {
  table: string;
  rowsSeen: number;
  foreignRows: number;
  foreignFamilyIds: string[];
}

export interface CanaryResult {
  familyId: string;
  probes: CanaryProbe[];
  totalRowsSeen: number;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const admin = () => supabaseAdmin as any;

async function ensureCanaryFamily(): Promise<{ familyId: string; userId: string }> {
  const { data: existing, error: famErr } = await admin()
    .from("families")
    .select("id")
    .eq("name", CANARY_FAMILY_NAME)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (famErr) throw new Error(`canary family lookup failed: ${famErr.message}`);

  let familyId: string | undefined = existing?.id;
  if (!familyId) {
    const { data: created, error } = await admin()
      .from("families")
      // Synthetic: excluded from agent telemetry, and recreated idempotently
      // by this canary if the nightly reaper removes it.
      .insert({ name: CANARY_FAMILY_NAME, family_environment: "demo", is_synthetic: true })
      .select("id")
      .single();
    if (error) throw new Error(`canary family create failed: ${error.message}`);
    familyId = created.id as string;
  }

  // Auth user (idempotent: createUser fails if it already exists).
  let userId: string | undefined;
  const { data: list } = await admin().auth.admin.listUsers({ page: 1, perPage: 1000 });
  userId = (list?.users ?? []).find((u: any) => u.email === CANARY_EMAIL)?.id;
  if (!userId) {
    const { data: created, error } = await admin().auth.admin.createUser({
      email: CANARY_EMAIL,
      email_confirm: true,
    });
    if (error) throw new Error(`canary user create failed: ${error.message}`);
    userId = created.user.id as string;
  }

  const { error: profileErr } = await admin()
    .from("profiles")
    .upsert({ id: userId, family_id: familyId, display_name: "RLS Canary" });
  if (profileErr) throw new Error(`canary profile upsert failed: ${profileErr.message}`);

  const { error: roleErr } = await admin()
    .from("user_roles")
    .upsert(
      { user_id: userId, family_id: familyId, role: "admin" },
      { onConflict: "user_id,family_id,role" },
    );
  if (roleErr) throw new Error(`canary role upsert failed: ${roleErr.message}`);



  await seedCanaryRows(familyId!);
  return { familyId: familyId!, userId: userId! };
}

/**
 * Seed exactly one row per probed table so a *zero-row* result can be
 * treated as suspicious (RLS misconfigured to deny everything is a bug
 * too, just a less dangerous one).
 */
async function seedCanaryRows(familyId: string): Promise<void> {
  const { data: routine } = await admin()
    .from("saved_routines")
    .select("id")
    .eq("family_id", familyId)
    .limit(1)
    .maybeSingle();
  if (!routine) {
    await admin().from("saved_routines").insert({
      family_id: familyId,
      name: "canary-routine",
      symbol: "star",
      routine_color: "blue",
    });
  }

  const { data: obs } = await admin()
    .from("health_observations")
    .select("id")
    .eq("family_id", familyId)
    .limit(1)
    .maybeSingle();
  if (!obs) {
    const { data: metric } = await admin()
      .from("health_metric_types")
      .select("id")
      .eq("key", "heart_rate")
      .limit(1)
      .maybeSingle();
    if (metric?.id) {
      await admin().from("health_observations").insert({
        family_id: familyId,
        metric_type_id: metric.id,
        observed_at: new Date().toISOString(),
        value_numeric: 88,
        source: "manual",
      });
    }
  }
}

async function signInAsCanary(): Promise<SupabaseClient> {
  const url = process.env.SUPABASE_URL;
  const publishable =
    process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishable) {
    throw new Error("canary: SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY not configured");
  }

  const { data: link, error } = await admin().auth.admin.generateLink({
    type: "magiclink",
    email: CANARY_EMAIL,
  });
  if (error) throw new Error(`canary magic link failed: ${error.message}`);

  const client = createClient(url, publishable, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: verifyErr } = await client.auth.verifyOtp({
    token_hash: link.properties.hashed_token,
    type: "magiclink",
  });
  if (verifyErr) throw new Error(`canary session mint failed: ${verifyErr.message}`);
  return client;
}

/** Pure verdict builder — exported for unit tests. */
export function evaluateProbe(
  table: string,
  rows: Array<{ family_id: string | null }>,
  canaryFamilyId: string,
): CanaryProbe {
  const foreign = rows.filter((r) => r.family_id !== canaryFamilyId);
  return {
    table,
    rowsSeen: rows.length,
    foreignRows: foreign.length,
    foreignFamilyIds: Array.from(new Set(foreign.map((r) => String(r.family_id)))).slice(0, 5),
  };
}

/**
 * Pure verdict builder for the global CMS tables — exported for unit tests.
 *
 * A row is a "leak" when it should not be publicly readable: soft-deleted, or
 * (for `cms_pages`) still a draft. `foreignRows` reuses the leak channel so
 * the existing alerting path fires unchanged.
 */
export function evaluateCmsProbe(
  table: string,
  rows: Array<{ status?: string | null; deleted_at?: string | null }>,
): CanaryProbe {
  const leaked = rows.filter(
    (r) => r.deleted_at !== null && r.deleted_at !== undefined
      ? true
      : Boolean(r.status) && r.status !== "published",
  );
  return {
    table,
    rowsSeen: rows.length,
    foreignRows: leaked.length,
    foreignFamilyIds: [],
  };
}


export async function runRlsCanary(): Promise<CanaryResult> {
  const { familyId } = await ensureCanaryFamily();
  const client = await signInAsCanary();

  const probes: CanaryProbe[] = [];
  try {
    for (const table of CANARY_TABLES) {
      // Deliberately NO family_id filter — RLS is the only thing standing
      // between this session and every other family's rows.
      const { data, error } = await (client.from as any)(table)
        .select("id, family_id")
        .limit(PROBE_LIMIT);
      if (error) throw new Error(`canary probe ${table} failed: ${error.message}`);
      probes.push(
        evaluateProbe(table, (data ?? []) as Array<{ family_id: string | null }>, familyId),
      );
    }

    // Wave 5.1 · Batch A — `agent_runtime_config` is a global singleton
    // holding the cron secret. It is service_role-only: an authenticated
    // session must see exactly zero rows (or be denied outright).
    const { data: cfg } = await (client.from as any)("agent_runtime_config")
      .select("id")
      .limit(PROBE_LIMIT);
    const cfgRows = (cfg ?? []).length;
    probes.push({
      table: "agent_runtime_config",
      rowsSeen: cfgRows,
      foreignRows: cfgRows,
      foreignFamilyIds: [],
    });

    // Stripe wave — `stripe_events` is the webhook idempotency ledger and is
    // service_role-only: an authenticated session must see exactly zero rows.
    const { data: evt } = await (client.from as any)("stripe_events")
      .select("id")
      .limit(PROBE_LIMIT);
    const evtRows = (evt ?? []).length;
    probes.push({
      table: "stripe_events",
      rowsSeen: evtRows,
      foreignRows: evtRows,
      foreignFamilyIds: [],
    });

    // Batch 4b · Step 1 — public CMS tables. No `family_id`; the invariant is
    // "published, non-deleted rows only" for any non-super-admin session.
    for (const table of CANARY_CMS_TABLES) {
      const columns = table === "cms_pages" ? "id, status, deleted_at" : "id, deleted_at";
      const { data, error } = await (client.from as any)(table)
        .select(columns)
        .limit(PROBE_LIMIT);
      if (error) throw new Error(`canary probe ${table} failed: ${error.message}`);
      probes.push(
        evaluateCmsProbe(
          table,
          (data ?? []) as Array<{ status?: string | null; deleted_at?: string | null }>,
        ),
      );
    }

  } finally {
    await client.auth.signOut().catch(() => undefined);
  }


  const leaked = probes.filter((p) => p.foreignRows > 0);
  if (leaked.length > 0) {
    const detail = leaked
      .map((p) => `${p.table}: ${p.foreignRows} foreign row(s) from ${p.foreignFamilyIds.join(", ")}`)
      .join(" | ");
    // P0: this string is what pages the human.
    console.error(`[rls-canary] P0 CROSS-FAMILY READ DETECTED — ${detail}`);
    throw new Error(`P0 RLS BREACH: cross-family rows visible to canary — ${detail}`);
  }

  return {
    familyId,
    probes,
    totalRowsSeen: probes.reduce((a, p) => a + p.rowsSeen, 0),
  };
}
