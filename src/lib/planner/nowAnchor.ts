/**
 * Pure helpers for Live-view "now" rendering signals.
 *
 * Extracted from `SharedQueueEditor.tsx` so they can be unit-tested and reused
 * without pulling in DnD / React. Both helpers are render-only — they never
 * mutate the queue and never feed back into `waterfall.ts`.
 *
 * Two rules:
 *
 *   1. `rowIsVisuallyPast` — when a row should receive the gray "past"
 *      styling. Flexible, uncompleted rows are NEVER past, even if the
 *      waterfall math placed their `computedEnd` before `now` (this happens
 *      on a fully-flexible day whose total duration is shorter than the
 *      time elapsed since the cursor anchor — e.g. a holiday queue at 17:00).
 *
 *   2. `resolveNowAnchor` — where the blue "Now" line + JumpToNowChip should
 *      land. Default: the first non-completed row with `computedEnd >= now`.
 *      Fallback (math exhausted before now): the FIRST uncompleted, non-gap
 *      row, so we never scroll to the bottom of an "all past" queue.
 */
import { hhmmToMinutes } from "@/lib/time/berlinNow";
import { getEstimatedDurationMinutes } from "@/lib/planner/waterfall";
import type {
  GapRow,
  WaterfallNode,
  WaterfallRow,
} from "@/lib/planner/waterfall";

export function rowIsVisuallyPast(
  node: WaterfallRow,
  nowMin: number | null,
): boolean {
  if (nowMin == null) return false;
  if (node.item.status === "completed") return true;
  if (node.isFixed) {
    // Live rows carry no derived end when none is stored: fall back to
    // start + estimated duration; unknown end is never "past" (an empty end
    // once read as 00:00 and flipped every future fixed row to "Zuvor").
    let endMin = node.computedEnd ? hhmmToMinutes(node.computedEnd) : null;
    if (endMin == null) {
      const startMin = node.computedStart ? hhmmToMinutes(node.computedStart) : null;
      if (startMin == null) return false;
      endMin = startMin + getEstimatedDurationMinutes(node.item);
    }
    return endMin < nowMin;
  }
  // Flexible, uncompleted row → never visually past.
  return false;
}

export type TimelineVisualState = "now" | "done" | "past" | "future";

/** One render-state contract for both activity and routine rows. */
export function resolveTimelineVisualState(input: {
  isNow: boolean;
  isCompleted: boolean;
  isVetoed: boolean;
  isPast: boolean;
  isFrozen: boolean;
}): TimelineVisualState {
  if (input.isNow) return "now";
  if (input.isCompleted || input.isVetoed) return "done";
  if (input.isPast || input.isFrozen) return "past";
  return "future";
}

export type NowAnchorResolution = {
  /** Index in the waterfall array where the divider should be inserted
   *  (and the anchor row begins). `-1` when no anchor exists. */
  index: number;
  /** Id of the anchor row, or `null` when no anchor exists. */
  itemId: string | null;
};

/**
 * Resolve the "Now" anchor for a waterfall.
 *
 * - Returns the first non-completed item row whose `computedEnd >= nowMin`.
 * - Fallback when none found: the first non-completed, non-gap row in the
 *   queue (so the JumpToNowChip targets the next thing to do, not the
 *   bottom of an exhausted flexible queue).
 * - Returns `{ index: -1, itemId: null }` when the queue has no uncompleted
 *   item rows at all (chip stays hidden).
 */
export function resolveNowAnchor(
  waterfall: WaterfallNode[],
  nowMin: number | null,
): NowAnchorResolution {
  if (nowMin == null) return { index: -1, itemId: null };

  let firstUncompletedIdx = -1;
  let firstUncompletedId: string | null = null;

  for (let idx = 0; idx < waterfall.length; idx++) {
    const node = waterfall[idx];
    if (node.kind !== "item") continue;
    if (node.item.status === "completed") continue;

    if (firstUncompletedIdx === -1) {
      firstUncompletedIdx = idx;
      firstUncompletedId = node.item.id;
    }

    const endMin = hhmmToMinutes(node.computedEnd) ?? 0;
    if (endMin >= nowMin) {
      return { index: idx, itemId: node.item.id };
    }
  }

  // Math exhausted before now → fall back to the first uncompleted row.
  return { index: firstUncompletedIdx, itemId: firstUncompletedId };
}

// Re-export for callers that already pulled types from waterfall.
export type { GapRow, WaterfallNode, WaterfallRow };
