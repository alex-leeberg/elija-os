/**
 * Lays a timed day promise into that day's plan (and takes it out again when
 * the promise moves or ends). Idempotent: the card carries
 * `metadata.wish_promise_id`; an existing card is never inserted twice.
 *
 * Safety:
 *  - never touches finished/started cards or locked/cleared days;
 *  - a future day without any rows is left alone, so the template pass still
 *    fills it (the rolling-horizon cron re-runs this after the template).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { elijaDayKey } from "@/lib/time/berlinNow";
import { promiseInsertIndex, segmentFor } from "@elija-os/core/kid/promisePlan";

type PromiseRow = {
  id: string; family_id: string; concept_id: string | null; label: string; kind: string;
  target_date: string | null; target_time: string | null; status: string; planned_item_id: string | null;
};

export type PromisePlanOutcome = "inserted" | "already_planned" | "removed" | "waiting_for_day" | "skipped";

async function removeStaleCards(familyId: string, promiseId: string, keepDayId: string | null): Promise<number> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("planned_day_items")
    .select("id, planned_day_id, completed_at, child_vetoed_at")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .contains("metadata", { wish_promise_id: promiseId });
  const stale = ((data ?? []) as Array<{ id: string; planned_day_id: string; completed_at: string | null; child_vetoed_at: string | null }>)
    .filter((r) => r.planned_day_id !== keepDayId && !r.completed_at && !r.child_vetoed_at);
  for (const r of stale) {
    await client.from("planned_day_items").update({ is_deleted: true }).eq("id", r.id).eq("family_id", familyId);
  }
  return stale.length;
}

export async function syncPromiseIntoPlan(familyId: string, promiseId: string): Promise<PromisePlanOutcome> {
  const client = supabaseAdmin as any;
  const { data: p } = await client
    .from("wish_promises")
    .select("id, family_id, concept_id, label, kind, target_date, target_time, status, planned_item_id")
    .eq("id", promiseId)
    .eq("family_id", familyId)
    .maybeSingle();
  const row = p as PromiseRow | null;
  if (!row) return "skipped";

  const today = elijaDayKey();
  const plannable = row.status === "active" && row.kind === "day" && !!row.target_date && !!row.target_time && row.target_date >= today;
  if (!plannable) {
    return (await removeStaleCards(familyId, row.id, null)) > 0 ? "removed" : "skipped";
  }

  const { data: day } = await client
    .from("planned_days")
    .select("id, is_locked, cleared_at")
    .eq("family_id", familyId)
    .eq("plan_date", row.target_date)
    .eq("is_deleted", false)
    .maybeSingle();
  await removeStaleCards(familyId, row.id, day?.id ?? null);
  if (!day?.id || day.is_locked || day.cleared_at) return "waiting_for_day";

  const { data: itemRows } = await client
    .from("planned_day_items")
    .select("id, position, start_time, metadata, parent_item_id")
    .eq("planned_day_id", day.id)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  const items = (itemRows ?? []) as Array<{ id: string; position: number; start_time: string | null; metadata: any; parent_item_id: string | null }>;
  const existing = items.find((i) => i.metadata?.wish_promise_id === row.id);
  if (existing) {
    // Parent moved the time (or an older insert lost the picture): keep the card in step.
    const patch: Record<string, unknown> = {};
    const moved = (existing.start_time ?? "").slice(0, 5) !== row.target_time;
    if (moved && !existing.parent_item_id) {
      // New time → new chronological place + segment among the other top-level rows.
      patch.start_time = row.target_time;
      patch.day_segment = segmentFor(row.target_time!);
      const others = items.filter((i) => !i.parent_item_id && i.id !== existing.id);
      const idx = promiseInsertIndex(others.map((i) => ({ id: i.id, position: i.position, startTime: i.start_time })), row.target_time!);
      const order = [...others.slice(0, idx), existing, ...others.slice(idx)];
      for (let k = 0; k < order.length; k++) {
        const r = order[k]!;
        if (r.id !== existing.id && r.position !== k) await client.from("planned_day_items").update({ position: k }).eq("id", r.id).eq("family_id", familyId);
      }
      patch.position = idx;
    } else if (moved) patch.start_time = row.target_time;
    if (row.concept_id) {
      const { data: c } = await client.from("activity_concepts").select("id, concept_key").eq("id", row.concept_id).maybeSingle();
      if (c) { patch.activity_concept_id = c.id; patch.concept_key = c.concept_key; }
    }
    if (Object.keys(patch).length) await client.from("planned_day_items").update(patch).eq("id", existing.id).eq("family_id", familyId).is("completed_at", null);
    if (row.planned_item_id !== existing.id) await client.from("wish_promises").update({ planned_item_id: existing.id }).eq("id", row.id).eq("family_id", familyId);
    return "already_planned";
  }
  const top = items.filter((i) => !i.parent_item_id);
  if (!top.length && row.target_date !== today) return "waiting_for_day"; // let the template fill it first

  const idx = promiseInsertIndex(top.map((i) => ({ id: i.id, position: i.position, startTime: i.start_time })), row.target_time!);
  const position = idx < top.length ? top[idx]!.position : (top.at(-1)?.position ?? -1) + 1;
  // Make room: every top-level row from that position moves one down.
  for (const r of [...top].reverse()) {
    if (r.position < position) break;
    await client.from("planned_day_items").update({ position: r.position + 1 }).eq("id", r.id).eq("family_id", familyId);
  }

  let concept: any = null;
  if (row.concept_id) {
    const { data: c } = await client
      .from("activity_concepts")
      .select("id, concept_key, label")
      .eq("id", row.concept_id)
      .maybeSingle();
    concept = c;
  }
  const { data: ins, error } = await client
    .from("planned_day_items")
    .insert({
      planned_day_id: day.id,
      family_id: familyId,
      position,
      day_segment: segmentFor(row.target_time!),
      start_time: row.target_time,
      start_time_is_fixed: true,
      activity_concept_id: concept?.id ?? null,
      concept_key: concept?.concept_key ?? null,
      label: concept?.label ?? row.label,
      min_duration_seconds: 0,
      source: "manual",
      is_locked: true,
      metadata: { wish_promise_id: row.id, origin: "wish_promise" },
    })
    .select("id")
    .single();
  if (error || !ins) throw new Error(`promise-plan-insert-failed: ${error?.message ?? "unknown"}`);
  await client.from("wish_promises").update({ planned_item_id: ins.id }).eq("id", row.id).eq("family_id", familyId);
  return "inserted";
}

/** Every timed promise of a day (cron after the template pass, Live on open). */
export async function syncDuePromisesForDate(familyId: string, planDate: string): Promise<number> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("wish_promises")
    .select("id")
    .eq("family_id", familyId)
    .eq("status", "active")
    .eq("kind", "day")
    .eq("target_date", planDate)
    .not("target_time", "is", null);
  let inserted = 0;
  for (const r of (data ?? []) as Array<{ id: string }>) {
    if ((await syncPromiseIntoPlan(familyId, r.id)) === "inserted") inserted += 1;
  }
  return inserted;
}
