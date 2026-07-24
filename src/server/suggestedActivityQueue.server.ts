/**
 * Phase 9.4 — Rolling Top-3 suggested activities.
 *
 * Read/Accept/Dismiss helpers backed by `suggested_activity_queue`.
 * "Accept" creates a planner item for today (queued, end of day).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

export type SuggestedActivity = {
  id: string;
  position: number;
  title: string;
  rationale: string | null;
  bridgeFromInterest: string | null;
  confidence: number | null;
  status: "active" | "accepted" | "snoozed" | "dismissed" | "expired";
  validUntil: string | null;
  createdAt: string;
};

const COLS =
  "id, position, title, rationale, bridge_from_interest, confidence, status, valid_until, created_at";

function rowToItem(r: any): SuggestedActivity {
  return {
    id: r.id,
    position: r.position,
    title: r.title,
    rationale: r.rationale ?? null,
    bridgeFromInterest: r.bridge_from_interest ?? null,
    confidence: r.confidence !== null && r.confidence !== undefined ? Number(r.confidence) : null,
    status: r.status,
    validUntil: r.valid_until ?? null,
    createdAt: r.created_at,
  };
}

export async function listActiveSuggestions(accessToken: string): Promise<SuggestedActivity[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data } = await (supabaseAdmin as any)
    .from("suggested_activity_queue")
    .select(COLS)
    .eq("family_id", admin.familyId)
    .eq("status", "active")
    .order("position", { ascending: true })
    .limit(3);
  return ((data ?? []) as any[]).map(rowToItem);
}

export async function dismissSuggestion(
  accessToken: string,
  id: string,
): Promise<{ ok: true }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { error } = await (supabaseAdmin as any)
    .from("suggested_activity_queue")
    .update({ status: "dismissed", acted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("dismiss-failed");
  return { ok: true };
}

/**
 * Accept a suggestion → create a planner_item for today (queued at end).
 * If a matching activity_concept exists, reuse it; otherwise create a stub.
 */
export async function acceptSuggestion(
  accessToken: string,
  id: string,
): Promise<{ ok: true; plannerItemId: string }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  const { data: row, error: loadErr } = await client
    .from("suggested_activity_queue")
    .select("id, title, activity_concept_id")
    .eq("id", id)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (loadErr || !row) throw new Error("suggestion-not-found");

  let conceptId: string | null = row.activity_concept_id;
  let conceptKey: string | null = null;

  if (!conceptId) {
    // No backing concept yet — synthesize one and remember its key.
    conceptKey = `ai_${row.id.slice(0, 8)}`;
    const { data: c, error: cErr } = await client
      .from("activity_concepts")
      .insert({
        family_id: admin.familyId,
        concept_key: conceptKey,
        label: String(row.title).slice(0, 120),
        default_min_duration_seconds: 0,
        created_by: admin.userId,
        updated_by: admin.userId,
      })
      .select("id, concept_key")
      .single();
    if (cErr || !c) throw new Error("concept-create-failed");
    conceptId = c.id;
    conceptKey = c.concept_key ?? conceptKey;
  } else {
    // Existing concept — look up its key so the planner row + mirror payload
    // carry the canonical concept_key instead of NULL (Bet #2 defuse: the
    // legacy `replace_today_planner_queue` RPC filters items by concept_key
    // before insert, and a NULL key would silently drop the row from Store A
    // even though Store B accepted it).
    const { data: ac } = await client
      .from("activity_concepts")
      .select("concept_key")
      .eq("id", conceptId)
      .eq("family_id", admin.familyId)
      .maybeSingle();
    conceptKey = (ac?.concept_key as string | undefined) ?? null;
  }

  const today = new Date().toISOString().slice(0, 10);
  const { appendSystemPlannedItem } = await import("./plannerSync.server");
  const result = await appendSystemPlannedItem({
    familyId: admin.familyId,
    planDate: today,
    activityConceptId: conceptId!,
    conceptKey,
    label: String(row.title).slice(0, 120),
    symbol: "✨",
    daySegment: "afternoon",
    minDurationSeconds: 0,
    source: "ai",
    isLocked: false,
    aiRationale: `Accepted suggestion ${id}`,
    metadata: { source: "ai_suggestion", suggestion_id: id },
  });
  if (!result.ok || !result.itemId) {
    throw new Error(`planner-insert-failed:${result.reason ?? "unknown"}`);
  }

  await client
    .from("suggested_activity_queue")
    .update({ status: "accepted", acted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("family_id", admin.familyId);

  return { ok: true, plannerItemId: result.itemId };
}
