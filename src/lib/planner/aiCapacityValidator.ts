/**
 * v4 — AI capacity validator.
 *
 * Pure module. Pairs with `getDayCapacityMap` (`waterfall.ts`) to enforce the
 * Queue-First invariant that AI cron paths never overfill the day.
 *
 * Contract:
 *  - Caller supplies the AI's proposed *new* (flexible) items as
 *    `{ minDurationSeconds }` rows and the day's current capacity map.
 *  - Validator sums `minDurationSeconds` across the proposal and compares to
 *    the total `freeMin` budget of remaining segments (segments are already
 *    `nowMin`-clipped by `getDayCapacityMap` when the caller passed `nowMin`).
 *  - If the sum exceeds the budget, items are rejected from the *tail* of the
 *    proposal in their incoming order until the remainder fits.
 *
 * Tail-rejection (vs. proportional or per-segment) matches the existing
 * AI prompt contract where earlier items have higher priority (the prompt
 * tells the model to plan top-down by day_segment + start_time order, see
 * `buildAiPlannerTaskPrompt`).
 */
import type { DayCapacityMap } from "./waterfall";

export type CapacityCandidate = {
  /** Mirrors `min_duration_seconds` on the AI tool output. */
  minDurationSeconds: number;
};

export type CapacityValidation<T extends CapacityCandidate> = {
  ok: boolean;
  /** Total free budget across the (already nowMin-clipped) day. */
  freeBudgetMin: number;
  /** Sum of proposed `minDurationSeconds` converted to minutes. */
  proposedMin: number;
  /** Subset of `items` that fits inside the budget (preserves order). */
  accepted: T[];
  /** Items dropped from the tail to keep the proposal in budget. */
  rejected: T[];
};

/**
 * Sum `freeMin` across the day's remaining segments — the budget the AI is
 * allowed to fill with new flexible items.
 */
export function totalFreeMinutes(map: DayCapacityMap): number {
  let total = 0;
  for (const seg of map.segments) total += seg.freeMin;
  return total;
}

/**
 * Reject items from the tail of `items` until the remaining sum of
 * `minDurationSeconds` (in minutes) fits inside `freeBudgetMin`.
 *
 * Pure — does not mutate `items` or `map`.
 */
export function validateAiPlanCapacity<T extends CapacityCandidate>(
  items: readonly T[],
  map: DayCapacityMap,
): CapacityValidation<T> {
  const freeBudgetMin = totalFreeMinutes(map);

  let runningMin = 0;
  const accepted: T[] = [];
  const rejected: T[] = [];
  let overflow = false;

  for (const item of items) {
    const itemMin = Math.max(0, Math.ceil((item.minDurationSeconds ?? 0) / 60));
    if (overflow || runningMin + itemMin > freeBudgetMin) {
      overflow = true;
      rejected.push(item);
      continue;
    }
    runningMin += itemMin;
    accepted.push(item);
  }

  const proposedMin = items.reduce(
    (acc, it) => acc + Math.max(0, Math.ceil((it.minDurationSeconds ?? 0) / 60)),
    0,
  );

  return {
    ok: rejected.length === 0,
    freeBudgetMin,
    proposedMin,
    accepted,
    rejected,
  };
}

/**
 * Render the `CAPACITY_BUDGET` block injected into the AI planner prompt so
 * the model knows, segment-by-segment, exactly how many minutes it may fill.
 *
 * Format is stable (tested) — the prompt asserts this layout, so any change
 * here must update `aiCapacityValidator.test.ts` and the prompt body together.
 */
export function buildCapacityBudgetBlock(map: DayCapacityMap): string {
  if (!map.segments.length) {
    return "(no capacity — day is fully consumed by fixed anchors)";
  }
  const lines = map.segments.map((seg, idx) => {
    const from = minutesToHHMM(seg.fromMin);
    const to = minutesToHHMM(seg.toMin);
    return `  ${idx + 1}. ${from}–${to}  free=${seg.freeMin}m  planned=${seg.plannedMin}m  capacity=${seg.capacityMin}m`;
  });
  const total = totalFreeMinutes(map);
  return [
    `Total free budget across remaining segments: ${total} minutes.`,
    `You MUST NOT propose flexible items whose summed min_duration_seconds`,
    `exceeds this budget. Items past the budget will be rejected server-side.`,
    `Per-segment breakdown:`,
    ...lines,
  ].join("\n");
}

function minutesToHHMM(min: number): string {
  const clamped = Math.max(0, Math.min(min, 24 * 60 - 1));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
