/**
 * G-3 — Cross-tenant RLS smoke test.
 *
 * Spins up two ephemeral users in two different families and asserts that
 * user A can never SELECT, UPDATE or DELETE user B's rows across our most
 * sensitive user-scoped tables. Also asserts the Wave 1 `deleted_at`
 * guarantee: soft-deleted rows vanish even for their own owner, and the
 * legacy `is_deleted` mirror stays in sync.
 *
 * Requests go through the real Data API with real user sessions, so the
 * live RLS policies — not a mock — are what gets exercised. Sessions are
 * minted admin-side via magic-link token hashes (email logins are disabled
 * on this project, so password sign-in is not available).
 *
 * The suite skips itself when backend credentials are absent, keeping
 * `bun test` green on machines without them.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Every test here hits the live Data API and mints real auth users; the 5s
// vitest default sits below real network latency and caused CI flakes.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 90_000 });

const URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ??
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  process.env.VITE_SUPABASE_ANON_KEY;

const CAN_RUN = Boolean(URL && SERVICE_KEY && PUBLISHABLE_KEY);

/**
 * Wave 5 · Batch C — the suite skips cleanly when backend credentials are
 * absent (including isolated open-source CI without live DB secrets). Set
 * `REQUIRE_RLS_SMOKE=1` or `REQUIRE_RLS_SMOKE=true` (e.g. in `bun run guard`
 * or live-DB CI) to turn a missing environment into a hard failure.
 */
const isTruthyEnv = (value: string | undefined) => value === "1" || value === "true";
const REQUIRED = isTruthyEnv(process.env["REQUIRE_RLS_SMOKE"]);
if (!CAN_RUN) {
  const missing = [
    URL ? null : "SUPABASE_URL",
    SERVICE_KEY ? null : "SUPABASE_SERVICE_ROLE_KEY",
    PUBLISHABLE_KEY ? null : "SUPABASE_PUBLISHABLE_KEY",
  ]
    .filter(Boolean)
    .join(", ");
  const message = `RLS smoke suite cannot run — missing ${missing}`;
  if (REQUIRED) throw new Error(message);
  // eslint-disable-next-line no-console
  console.warn(`[rls-smoke] SKIPPED: ${message} (set REQUIRE_RLS_SMOKE=1 to enforce)`);
}

const admin: any = CAN_RUN
  ? createClient(URL!, SERVICE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

const tag = `rls-smoke-${Date.now()}`;

type Tenant = {
  familyId: string;
  userId: string;
  client: SupabaseClient;
  routineId: string;
  observationId: string;
};

async function signInAs(email: string): Promise<SupabaseClient> {
  const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const client = createClient(URL!, PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: verifyErr } = await client.auth.verifyOtp({
    token_hash: link.properties.hashed_token,
    type: "magiclink",
  });
  if (verifyErr) throw verifyErr;
  return client;
}

async function createTenant(label: string, metricTypeId: string): Promise<Tenant> {
  const email = `${tag}-${label}@example.invalid`;

  const { data: family, error: famErr } = await admin
    .from("families")
    // `is_synthetic` keeps this tenant out of agent telemetry and makes it
    // eligible for the nightly reaper if teardown ever fails.
    .insert({ name: `${tag}-${label}`, family_environment: "demo", is_synthetic: true })
    .select("id")
    .single();
  if (famErr) throw famErr;

  const { data: created, error: userErr } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
  });
  if (userErr) throw userErr;
  const userId = created.user.id as string;

  await admin.from("profiles").upsert({ id: userId, family_id: family.id, display_name: label });
  const { error: roleErr } = await admin
    .from("user_roles")
    .insert({ user_id: userId, family_id: family.id, role: "admin" });
  if (roleErr) throw roleErr;

  const { data: routine, error: rErr } = await admin
    .from("saved_routines")
    .insert({
      family_id: family.id,
      name: `${tag}-${label}-routine`,
      symbol: "star",
      routine_color: "blue",
    })
    .select("id")
    .single();
  if (rErr) throw rErr;

  const { data: obs, error: oErr } = await admin
    .from("health_observations")
    .insert({
      family_id: family.id,
      metric_type_id: metricTypeId,
      observed_at: new Date().toISOString(),
      value_numeric: 90,
      source: "manual",
    })
    .select("id")
    .single();
  if (oErr) throw oErr;

  return {
    familyId: family.id,
    userId,
    client: await signInAs(email),
    routineId: routine.id,
    observationId: obs.id,
  };
}

async function destroyTenant(t: Tenant | undefined) {
  if (!t) return;
  // Removing the auth user cascades the fixture rows; the family row is
  // soft-deleted so the hard-delete lint gate stays satisfied.
  await admin.from("families").update({ deleted_at: new Date().toISOString() }).eq("id", t.familyId);
  await admin.auth.admin.deleteUser(t.userId).catch(() => undefined);
}

describe.skipIf(!CAN_RUN)("RLS cross-tenant isolation", () => {
  let a: Tenant;
  let b: Tenant;

  beforeAll(async () => {
    const { data: metric, error: metricError } = await admin
      .from("health_metric_types")
      .select("id")
      .eq("key", "heart_rate")
      .is("family_id", null)
      .maybeSingle();
    // Surface the API error: a silent `null` used to be reported as "missing
    // seed row" even when the real cause was a transport/permission failure.
    if (metricError) throw new Error(`heart_rate lookup failed: ${metricError.message}`);
    if (!metric) throw new Error("heart_rate metric type missing");

    a = await createTenant("a", metric.id);
    b = await createTenant("b", metric.id);
  }, 90_000);

  afterAll(async () => {
    await destroyTenant(a);
    await destroyTenant(b);
    // The CMS probes write global (non-family) rows, so tenant teardown does
    // not reach them. Without this every CI run leaves junk in the CMS list.
    await (admin.from as any)("cms_pages").delete().like("slug", "rls-smoke-cms-%");
    // Billing probes: the family row is only SOFT-deleted, so its
    // billing_customers row survives, and stripe_events is global. Both used
    // to accumulate one row per CI run and polluted the live billing audit.
    await (admin.from as any)("billing_customers")
      .delete()
      .like("stripe_customer_id", "cus_rls-smoke-%");
    await (admin.from as any)("stripe_events")
      .delete()
      .like("stripe_event_id", "evt_rls-smoke-%");

    // Teardown deletes two full tenants plus auth users over the network; 90s
    // is not enough headroom on a slow link and the timeout fails a green run.
  }, 180_000);


  it("user A reads only its own saved_routines", async () => {
    const { data } = await a.client.from("saved_routines").select("id, family_id");
    const ids = (data ?? []).map((r: any) => r.id);
    expect(ids).toContain(a.routineId);
    expect(ids).not.toContain(b.routineId);
    expect((data ?? []).every((r: any) => r.family_id === a.familyId)).toBe(true);
  });

  it("user A reads only its own health_observations", async () => {
    const { data } = await a.client.from("health_observations").select("id, family_id");
    const ids = (data ?? []).map((r: any) => r.id);
    expect(ids).toContain(a.observationId);
    expect(ids).not.toContain(b.observationId);
    expect((data ?? []).every((r: any) => r.family_id === a.familyId)).toBe(true);
  });

  it("user A cannot read user B's rows by id", async () => {
    for (const [table, id] of [
      ["saved_routines", b.routineId],
      ["health_observations", b.observationId],
    ] as const) {
      const { data } = await a.client.from(table).select("id").eq("id", id);
      expect(data ?? []).toHaveLength(0);
    }
  });

  it("user A cannot update user B's rows", async () => {
    await a.client.from("saved_routines").update({ name: "hijacked" }).eq("id", b.routineId);
    const { data } = await admin
      .from("saved_routines")
      .select("name")
      .eq("id", b.routineId)
      .single();
    expect(data.name).not.toBe("hijacked");
  });

  it("user A cannot delete user B's rows", async () => {
    await a.client.from("saved_routines").delete().eq("id", b.routineId);
    await a.client.from("health_observations").delete().eq("id", b.observationId);

    const { count: routines } = await admin
      .from("saved_routines")
      .select("id", { count: "exact", head: true })
      .eq("id", b.routineId);
    const { count: observations } = await admin
      .from("health_observations")
      .select("id", { count: "exact", head: true })
      .eq("id", b.observationId);
    expect(routines).toBe(1);
    expect(observations).toBe(1);
  });

  it("user A cannot soft-delete user B's rows", async () => {
    await a.client
      .from("saved_routines")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", b.routineId);
    const { data } = await admin
      .from("saved_routines")
      .select("deleted_at")
      .eq("id", b.routineId)
      .single();
    expect(data.deleted_at).toBeNull();
  });

  it("user A cannot insert rows into user B's family", async () => {
    const { error } = await a.client
      .from("saved_routines")
      .insert({ family_id: b.familyId, name: "intruder", symbol: "star", routine_color: "red" });
    expect(error).toBeTruthy();
  });

  it("soft-deleted rows disappear from their own owner's reads", async () => {
    await admin
      .from("saved_routines")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", a.routineId);

    const { data } = await a.client.from("saved_routines").select("id").eq("id", a.routineId);
    expect(data ?? []).toHaveLength(0);

    const { data: raw } = await admin
      .from("saved_routines")
      .select("is_deleted")
      .eq("id", a.routineId)
      .single();
    expect(raw.is_deleted).toBe(true);
  });

  it("clearing deleted_at restores visibility and resets is_deleted", async () => {
    await admin.from("saved_routines").update({ deleted_at: null }).eq("id", a.routineId);

    const { data } = await a.client.from("saved_routines").select("id").eq("id", a.routineId);
    expect((data ?? []).map((r: any) => r.id)).toEqual([a.routineId]);

    const { data: raw } = await admin
      .from("saved_routines")
      .select("is_deleted")
      .eq("id", a.routineId)
      .single();
    expect(raw.is_deleted).toBe(false);
  });

  it("authenticated users cannot read agent_runtime_config (cron secret)", async () => {
    // Wave 5.1 · Batch A — the table is service_role-only. Either the read is
    // denied, or it returns zero rows; both are acceptable, leaking the
    // cron_secret is not.
    const { data, error } = await (a.client.from as any)("agent_runtime_config").select("*");
    if (!error) expect(data ?? []).toHaveLength(0);
    expect((data ?? []).some((r: any) => r.cron_secret)).toBe(false);
  });

  it("authenticated users cannot write agent_runtime_config", async () => {
    const { error } = await (a.client.from as any)("agent_runtime_config").insert({
      cron_secret: "attacker",
      think_url: "https://evil.example",
    });
    expect(error).toBeTruthy();
  });

  // ── CMS (global marketing content, not family-scoped) ──────────────────
  it("visitors read only published, non-deleted CMS pages", async () => {
    const slugBase = `rls-smoke-cms-${Date.now()}`;
    const rows = [
      { slug: `${slugBase}-live`, locale: "de", title: "Live", status: "published" },
      { slug: `${slugBase}-draft`, locale: "de", title: "Draft", status: "draft" },
      {
        slug: `${slugBase}-gone`,
        locale: "de",
        title: "Deleted",
        status: "published",
        deleted_at: new Date().toISOString(),
      },
    ];
    const { data: inserted, error: insertErr } = await admin
      .from("cms_pages")
      .insert(rows)
      .select("id, slug");
    expect(insertErr).toBeNull();

    const anonClient = createClient(URL!, PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: visible } = await (anonClient.from as any)("cms_pages")
      .select("slug")
      .in(
        "slug",
        rows.map((r) => r.slug),
      );
    const slugs = (visible ?? []).map((r: any) => r.slug);
    expect(slugs).toEqual([`${slugBase}-live`]);

    await admin
      .from("cms_pages")
      .update({ deleted_at: new Date().toISOString() })
      .in(
        "id",
        (inserted ?? []).map((r: any) => r.id),
      );
  });

  it("authenticated users cannot write CMS content", async () => {
    const insert = await (a.client.from as any)("cms_pages").insert({
      slug: `rls-smoke-cms-attack-${Date.now()}`,
      locale: "de",
      title: "Attacker",
      status: "published",
    });
    expect(insert.error).toBeTruthy();

    const blockInsert = await (a.client.from as any)("cms_page_blocks").insert({
      page_id: a.familyId, // any uuid — the policy must reject before FK checks matter
      content_md: "pwned",
    });
    expect(blockInsert.error).toBeTruthy();
  });

  // ── Public demo surface (anon, elija.life) ─────────────────────────────
  // Since the Golden Tenant pivot the demo is served through a real (sandbox)
  // session, not anon reads — every `anon` policy was dropped. These tests lock
  // that in: anon sees NOTHING, including the demo tenant.
  const PUBLIC_DEMO_FAMILY_ID = "00000000-0000-4000-a000-00000000de01";

  function anon() {
    return createClient(URL!, PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  it("anon cannot read any family, not even the public demo tenant", async () => {
    const { data, error } = await (anon().from as any)("families").select("id, is_public_demo");
    const rows = data ?? [];
    expect(error === null || Boolean(error)).toBe(true);
    expect(rows.length).toBe(0);
  });


  it("anon cannot read any health table for the public demo family", async () => {
    const healthTables = [
      "health_observations",
      "health_observations_daily",
      "health_observations_minute",
      "daily_logbook_entries",
      "documents_registry",
      "caregiver_profiles",
      "profiles",
    ];
    const client = anon();
    for (const table of healthTables) {
      const { data, error } = await (client.from as any)(table)
        .select("*")
        .eq("family_id", PUBLIC_DEMO_FAMILY_ID);
      // Either the grant/policy denies the read outright, or it yields nothing.
      if (!error) expect(data ?? [], `${table} leaked rows to anon`).toHaveLength(0);
    }
  });

  it("anon cannot write the public demo planner tables", async () => {
    const client = anon();
    const dayInsert = await (client.from as any)("planned_days").insert({
      family_id: PUBLIC_DEMO_FAMILY_ID,
      day_date: "2026-01-01",
    });
    expect(dayInsert.error).toBeTruthy();

    const routineInsert = await (client.from as any)("saved_routines").insert({
      family_id: PUBLIC_DEMO_FAMILY_ID,
      name: "anon-attack",
      symbol: "star",
      routine_color: "blue",
    });
    expect(routineInsert.error).toBeTruthy();
  });

  it("anon cannot read a non-demo family's planner rows", async () => {
    const client = anon();
    const { data: routines } = await (client.from as any)("saved_routines")
      .select("id")
      .eq("family_id", a.familyId);
    expect(routines ?? []).toHaveLength(0);

    const { data: items } = await (client.from as any)("planned_day_items")
      .select("id")
      .eq("family_id", b.familyId);
    expect(items ?? []).toHaveLength(0);
  });

  // ---- Stripe billing (pay-upfront) ----------------------------------

  it("billing catalogue is readable, but only authenticated", async () => {
    const { data, error } = await (a.client.from as any)("billing_products")
      .select("sku, amount_cents");
    expect(error).toBeNull();
    expect((data ?? []).length).toBeGreaterThan(0);

    const { data: anonRows } = await (anon().from as any)("billing_products").select("sku");
    expect(anonRows ?? []).toHaveLength(0);
  });

  it("a family admin never sees another family's billing_customers row", async () => {
    await admin.from("billing_customers").insert([
      { family_id: a.familyId, stripe_customer_id: `cus_${tag}_a` },
      { family_id: b.familyId, stripe_customer_id: `cus_${tag}_b` },
    ]);

    const { data } = await (a.client.from as any)("billing_customers")
      .select("family_id, stripe_customer_id");
    const rows = data ?? [];
    expect(rows.every((r: any) => r.family_id === a.familyId)).toBe(true);
    expect(rows.map((r: any) => r.stripe_customer_id)).not.toContain(`cus_${tag}_b`);

    // And no client may forge or mutate billing state.
    const upd = await (a.client.from as any)("billing_customers")
      .update({ setup_paid_at: new Date().toISOString() })
      .eq("family_id", a.familyId)
      .select("family_id");
    expect(upd.error ?? (upd.data ?? []).length === 0).toBeTruthy();
  });

  it("every stored setup_payment_intent_id is a real pi_ reference (Wave 6 / B1)", async () => {
    // A `cs_...` session id here means the refund path is silently broken:
    // stripe.refunds.create would reject it AFTER the data was erased.
    const { data } = await admin
      .from("billing_customers")
      .select("family_id, setup_payment_intent_id")
      .not("setup_payment_intent_id", "is", null);
    const bad = (data ?? []).filter(
      (r: any) => !/^pi_[A-Za-z0-9_]+$/.test(String(r.setup_payment_intent_id)),
    );
    expect(bad).toHaveLength(0);
  });

  it("stripe_events is service-role only — invisible to users and anon", async () => {
    await admin.from("stripe_events").insert({
      stripe_event_id: `evt_${tag}`,
      event_type: "checkout.session.completed",
    });

    const { data: userRows } = await (a.client.from as any)("stripe_events").select("id");
    expect(userRows ?? []).toHaveLength(0);

    const { data: anonRows } = await (anon().from as any)("stripe_events").select("id");
    expect(anonRows ?? []).toHaveLength(0);
  });

  // ---- Public full-app demo viewer (Wave 7) ---------------------------
  //
  // The marketing surface hands visitors a REAL Supabase session holding the
  // `viewer` role in the demo family. `viewer` must read that tenant and
  // nothing else, and must never write anywhere.

  it("the demo viewer role reads the demo tenant but can never mutate it", async () => {
    const email = `demo-viewer-${tag}@example.com`;
    const { data: created } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
    });
    const viewerId = created.user.id;
    await admin.from("user_roles").insert({
      user_id: viewerId,
      family_id: PUBLIC_DEMO_FAMILY_ID,
      role: "viewer",
      created_by: viewerId,
      updated_by: viewerId,
    });

    const viewer = await signInAs(email);

    // READ: allowed inside the demo family.
    const read = await (viewer.from as any)("planned_day_items")
      .select("id")
      .eq("family_id", PUBLIC_DEMO_FAMILY_ID);
    expect(read.error).toBeNull();

    // WRITE: every verb is refused (`can_manage_family` excludes `viewer`).
    const insert = await (viewer.from as any)("saved_routines").insert({
      family_id: PUBLIC_DEMO_FAMILY_ID,
      name: "viewer-attack",
      symbol: "star",
      routine_color: "blue",
    });
    expect(insert.error).toBeTruthy();

    const update = await (viewer.from as any)("planned_day_items")
      .update({ status: "completed" })
      .eq("family_id", PUBLIC_DEMO_FAMILY_ID)
      .select("id");
    expect(update.error ?? (update.data ?? []).length === 0).toBeTruthy();

    const del = await (viewer.from as any)("planned_day_items")
      .delete()
      .eq("family_id", PUBLIC_DEMO_FAMILY_ID)
      .select("id");
    expect(del.error ?? (del.data ?? []).length === 0).toBeTruthy();

    // And it is confined to the demo tenant — no other family is visible.
    const cross = await (viewer.from as any)("saved_routines")
      .select("id")
      .eq("family_id", a.familyId);
    expect(cross.data ?? []).toHaveLength(0);

    await admin.from("user_roles").delete().eq("user_id", viewerId);
    await admin.auth.admin.deleteUser(viewerId);
  });

  it("the demo viewer cannot escalate itself by inserting a caregiver role", async () => {
    const email = `demo-escalate-${tag}@example.com`;
    const { data: created } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
    });
    const viewerId = created.user.id;
    await admin.from("user_roles").insert({
      user_id: viewerId,
      family_id: PUBLIC_DEMO_FAMILY_ID,
      role: "viewer",
      created_by: viewerId,
      updated_by: viewerId,
    });

    const viewer = await signInAs(email);
    const escalate = await (viewer.from as any)("user_roles").insert({
      user_id: viewerId,
      family_id: PUBLIC_DEMO_FAMILY_ID,
      role: "caregiver",
      created_by: viewerId,
      updated_by: viewerId,
    });
    expect(escalate.error).toBeTruthy();

    await admin.from("user_roles").delete().eq("user_id", viewerId);
    await admin.auth.admin.deleteUser(viewerId);
  });
});

