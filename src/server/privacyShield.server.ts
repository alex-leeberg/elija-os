/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Read + manage the family's privacy shield: daily counters (numbers only,
 * never content) and the protected-words list. Admin-verified per call.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

function berlinDay(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
}

export type ShieldCounts = { requests: number; names: number; contacts: number; documents: number; blocked: number };

/**
 * Synthetic, deterministic 30-day history for the Demo Master and Sandbox.
 * Computed at read time (never stored), so the 20-minute reset can't wipe it
 * and nobody can edit it. Demo data is labelled synthetic everywhere.
 */
function demoShieldHistory(): { today: ShieldCounts; month: ShieldCounts; lastRequestAt: string } {
  const today: ShieldCounts = { requests: 0, names: 0, contacts: 0, documents: 0, blocked: 0 };
  const month: ShieldCounts = { requests: 0, names: 0, contacts: 0, documents: 0, blocked: 0 };
  const dayMs = 86_400_000;
  const base = Math.floor(Date.now() / dayMs);
  for (let i = 0; i < 30; i += 1) {
    const seed = (base - i) * 2654435761;
    const r = (n: number) => Math.abs(Math.sin(seed + n) * 10_000) % 1;
    const day: ShieldCounts = {
      requests: 18 + Math.floor(r(1) * 22),
      names: 24 + Math.floor(r(2) * 31),
      contacts: 1 + Math.floor(r(3) * 5),
      documents: r(4) > 0.8 ? 1 : 0,
      blocked: r(5) > 0.93 ? 1 : 0,
    };
    for (const k of Object.keys(month) as (keyof ShieldCounts)[]) {
      month[k] += day[k];
      if (i === 0) today[k] = day[k];
    }
  }
  return { today, month, lastRequestAt: new Date(Date.now() - 7 * 60_000).toISOString() };
}

export async function getShieldStatus(input: { accessToken: string }) {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const { DEMO_MASTER_FAMILY_ID, DEMO_SANDBOX_FAMILY_ID } = await import("@/lib/demo/sandboxPolicy");
  const isDemo = admin.familyId === DEMO_MASTER_FAMILY_ID || admin.familyId === DEMO_SANDBOX_FAMILY_ID;
  const client = supabaseAdmin as any;
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const [days, terms, scans, kids, contacts, carers] = await Promise.all([
    client
      .from("privacy_shield_daily")
      .select("day, requests, names, contacts, documents, blocked, last_request_at")
      .eq("family_id", admin.familyId)
      .gte("day", since),
    client
      .from("privacy_protected_terms")
      .select("id, term, source")
      .eq("family_id", admin.familyId)
      .order("created_at", { ascending: false })
      .limit(200),
    client
      .from("documents_registry")
      .select("id, title, created_at")
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .eq("metadata->>ai_status", "needs_consent")
      .order("created_at", { ascending: false })
      .limit(50),
    client.from("child_profiles").select("display_name").eq("family_id", admin.familyId),
    client.from("social_contacts").select("display_name").eq("family_id", admin.familyId),
    client.from("caregiver_profiles").select("display_name").eq("family_id", admin.familyId),
  ]);
  const seen = new Set<string>();
  const autoTerms: string[] = [];
  for (const r of [...(kids.data ?? []), ...(carers.data ?? []), ...(contacts.data ?? [])] as any[]) {
    const n = String(r?.display_name ?? "").replace(/\s+/g, " ").trim();
    if (n.length < 2 || seen.has(n.toLowerCase())) continue;
    seen.add(n.toLowerCase());
    autoTerms.push(n);
  }
  const zero = (): ShieldCounts => ({ requests: 0, names: 0, contacts: 0, documents: 0, blocked: 0 });
  const today = zero();
  const month = zero();
  let lastRequestAt: string | null = null;
  const todayKey = berlinDay();
  for (const r of (days.data ?? []) as any[]) {
    for (const k of Object.keys(month) as (keyof ShieldCounts)[]) {
      month[k] += Number(r[k] ?? 0);
      if (r.day === todayKey) today[k] += Number(r[k] ?? 0);
    }
    if (r.last_request_at && (!lastRequestAt || r.last_request_at > lastRequestAt)) lastRequestAt = r.last_request_at;
  }
  const demo = isDemo ? demoShieldHistory() : null;
  return {
    today: demo?.today ?? today,
    month: demo?.month ?? month,
    lastRequestAt: demo?.lastRequestAt ?? lastRequestAt,
    pendingScans: ((scans.data ?? []) as any[]).map((d) => ({ id: String(d.id), title: String(d.title ?? "") })),
    autoTerms,
    terms: ((terms.data ?? []) as any[]).map((t) => ({ id: String(t.id), term: String(t.term), source: String(t.source) })),
  };
}

export async function addShieldTerm(input: { accessToken: string; term: string }) {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const term = input.term.replace(/\s+/g, " ").trim();
  const { error } = await (supabaseAdmin as any)
    .from("privacy_protected_terms")
    .insert({ family_id: admin.familyId, term, source: "manual", created_by: admin.userId });
  if (error && error.code !== "23505") throw new Error("add-term-failed");
  const { invalidateAiNameMap } = await import("./aiGateway.server");
  invalidateAiNameMap();
  return { ok: true };
}

export async function removeShieldTerm(input: { accessToken: string; id: string }) {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const { error } = await (supabaseAdmin as any)
    .from("privacy_protected_terms")
    .delete()
    .eq("id", input.id)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("remove-term-failed");
  const { invalidateAiNameMap } = await import("./aiGateway.server");
  invalidateAiNameMap();
  return { ok: true };
}
