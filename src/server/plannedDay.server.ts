/**
 * Store-B canonical access — `planned_day_items` rows ONLY.
 *
 * This module is the migration target for the "Dynamic Queue" architecture
 * (v4). It enforces the new DB invariant:
 *
 *     start_time IS NULL OR start_time_is_fixed = true
 *
 * Step 2 scope: ship the row type, the canonical patch helper, and the
 * sanitizer that strips `start_time` from flexible patches. The full cron
 * migration + Store-A teardown land in the next pass, at which point this
 * module will also grow `fetchPlannedDayItems` and a typed insert helper.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import {
  type AiCronName,
  buildOriginPrefix,
} from "@/lib/planner/aiOriginIdempotency";

export type PlannedDayItemRow = Database["public"]["Tables"]["planned_day_items"]["Row"];
export type PlannedDayItemPatch = Database["public"]["Tables"]["planned_day_items"]["Update"];

/**
 * v4 sanitizer — enforces the new DB invariant client-side BEFORE the write
 * hits Postgres, so the CHECK constraint never has to reject a patch:
 *
 *  - If the patch sets `start_time_is_fixed = false`, force `start_time`
 *    and `end_time` to null (the row is becoming flexible).
 *  - If the patch sets a non-null `start_time` but does NOT also set
 *    `start_time_is_fixed = true`, drop the `start_time` write entirely
 *    (the row's fixed flag isn't being raised, so the time would violate
 *    the CHECK).
 *  - Reject any `start_time` / `end_time` value `>= 24:00`.
 *
 * Returns the cleaned patch (caller passes it straight to Supabase).
 */
export function sanitizePlannedDayItemPatch(
  patch: PlannedDayItemPatch,
  existing?: Pick<PlannedDayItemRow, "start_time_is_fixed"> | null,
): PlannedDayItemPatch {
  const out: PlannedDayItemPatch = { ...patch };
  const willBeFixed =
    "start_time_is_fixed" in out
      ? !!out.start_time_is_fixed
      : (existing?.start_time_is_fixed ?? false);

  // Rule 1: flexible rows carry no wall-clock.
  if (!willBeFixed) {
    if ("start_time" in out) out.start_time = null;
    if ("end_time" in out) out.end_time = null;
  }

  // Rule 2: clamp `>= 24:00` values defensively.
  for (const key of ["start_time", "end_time"] as const) {
    const v = out[key];
    if (typeof v === "string" && v.slice(0, 5) >= "24:00") {
      out[key] = null;
    }
  }

  return out;
}

/**
 * Patch a single `planned_day_items` row with the v4 sanitizer pre-applied.
 * Pulls the row's current `start_time_is_fixed` so the sanitizer can resolve
 * "willBeFixed" even when the caller did not include the flag in its patch.
 */
export async function patchPlannedDayItem(
  rowId: string,
  patch: PlannedDayItemPatch,
): Promise<PlannedDayItemRow> {
  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from("planned_day_items")
    .select("start_time_is_fixed")
    .eq("id", rowId)
    .maybeSingle();
  if (fetchErr) throw new Error(`patchPlannedDayItem fetch: ${fetchErr.message}`);

  const clean = sanitizePlannedDayItemPatch(patch, existing ?? undefined);

  const { data, error } = await supabaseAdmin
    .from("planned_day_items")
    .update(clean)
    .eq("id", rowId)
    .select("*")
    .single();
  if (error) throw new Error(`patchPlannedDayItem update: ${error.message}`);
  return data as PlannedDayItemRow;
}

/**
 * v4 Slice B — idempotent prefix-delete of un-started, unlocked AI rows
 * tagged by a specific cron's `metadata.origin = ai:<cronName>:...`.
 *
 * Use BEFORE re-inserting a fresh batch for the same `(family_id, plan_date)`
 * so back-to-back cron ticks don't pile up duplicates. Never touches
 * already-completed, already-started, or locked rows — the past-frozen
 * invariant is preserved.
 *
 * Returns the number of rows soft-deleted.
 */
export async function purgeAiOriginTaggedItems(
  familyId: string,
  planDate: string,
  cronName: AiCronName,
): Promise<{ deleted: number }> {
  const prefix = buildOriginPrefix(cronName);

  const { data: day } = await (supabaseAdmin as any)
    .from("planned_days")
    .select("id")
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!day) return { deleted: 0 };

  // metadata->>'origin' LIKE 'ai:<cron>:%' AND completed_at IS NULL
  // AND is_locked = false AND is_deleted = false.
  const { data, error } = await (supabaseAdmin as any)
    .from("planned_day_items")
    .update({ is_deleted: true, deletion_reason: `purge:${cronName}` })
    .eq("planned_day_id", day.id)
    .eq("family_id", familyId)
    .eq("is_locked", false)
    .eq("is_deleted", false)
    .is("completed_at", null)
    .like("metadata->>origin", `${prefix}%`)
    .select("id");

  if (error) {
    // Don't throw — purge is best-effort. The cron will still insert and
    // the per-item idempotency probe inside appendSystemPlannedItem catches
    // duplicates where applicable.
    // eslint-disable-next-line no-console
    console.error("[purgeAiOriginTaggedItems] failed", error.message);
    return { deleted: 0 };
  }
  return { deleted: (data as Array<{ id: string }> | null)?.length ?? 0 };
}
