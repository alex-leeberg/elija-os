/**
 * "Tag entlasten" — the RULE-BASED answer to a tipping point.
 *
 * The energy account can predict that the day runs empty. Until now the only
 * offered answer was the AI ("fill the gaps"), which adds programme instead of
 * taking load away. This module does the opposite, deterministically and for
 * free: it drops the heaviest remaining drains until the forecast is back above
 * the safety floor, and — if that is not enough — reports how many recovery
 * blocks the caller should append.
 *
 * Guarantees (the reason this is pure and tested):
 *  - the PAST is untouchable: only rows in the mutable window from
 *    `splitDayAtNow` are candidates,
 *  - fixed clock times and locked rows are untouchable (school, therapy, meds),
 *  - routine containers are never dropped — their children carry the load,
 *  - completed and vetoed rows are never dropped (they are protocol),
 *  - the heaviest drain goes first, so the fewest possible rows disappear.
 *
 * Pure + React-free; tested in relieveDay.test.ts.
 */

import {
  ENERGY_FLOOR,
  bookedEnergyDelta,
  projectAnchoredDayLedger,
  type LedgerAnchor,
  type LedgerItem,
} from "../energy/ledger";
import { splitDayAtNow } from "./dayReplanGuard";

export type RelieveItem = LedgerItem & {
  endTime?: string | null;
  estimatedDurationMinutes?: number;
  /** A real appointment — never moved, never dropped. */
  startTimeIsFixed?: boolean | null;
  /** Explicitly pinned by a parent. */
  isLocked?: boolean | null;
};

export type DayReliefPlan = {
  /** Rows to remove, heaviest drain first. */
  removeIds: string[];
  /** Projected end-of-day charge before any relief. */
  forecastBefore: number;
  /** Projected end-of-day charge after the removals. */
  forecastAfter: number;
  /** Charge the plan tries to stay above. */
  target: number;
  /** True when the removals alone reach the target. */
  reachedTarget: boolean;
  /**
   * How many recovery rows (a charging activity) the caller should append to
   * close the remaining gap. 0 when the removals were enough.
   */
  recoveryCount: number;
};

const DEFAULT_MARGIN = 8;
const MAX_RECOVERY_ROWS = 3;

export function planDayRelief(input: {
  startCharge: number;
  anchor?: LedgerAnchor | null;
  items: RelieveItem[];
  /** Minutes of day for "now" (Berlin) — the past/future boundary. */
  nowMinutes: number;
  /** Floor plus margin; defaults to the ledger floor + 8 points of headroom. */
  target?: number;
  /** Signed delta of the recovery activity the caller can insert (> 0). */
  recoveryDelta?: number;
}): DayReliefPlan {
  const target = input.target ?? ENERGY_FLOOR + DEFAULT_MARGIN;
  const project = (items: RelieveItem[]) =>
    projectAnchoredDayLedger({
      startCharge: input.startCharge,
      anchor: input.anchor ?? null,
      items,
    }).endCharge;

  const forecastBefore = project(input.items);
  if (forecastBefore >= target) {
    return {
      removeIds: [],
      forecastBefore,
      forecastAfter: forecastBefore,
      target,
      reachedTarget: true,
      recoveryCount: 0,
    };
  }

  const { mutable } = splitDayAtNow(input.items, input.nowMinutes);
  const mutableIds = new Set(mutable.map((item) => item.id));

  const candidates = input.items
    .filter(
      (item) =>
        mutableIds.has(item.id) &&
        item.isRoutine !== true &&
        !item.completedAt &&
        !item.vetoedAt &&
        item.startTimeIsFixed !== true &&
        item.isLocked !== true &&
        bookedEnergyDelta(item) < 0,
    )
    // Heaviest drain first; stable for equal weights (later rows keep order).
    .sort((a, b) => bookedEnergyDelta(a) - bookedEnergyDelta(b));

  const removeIds: string[] = [];
  const removed = new Set<string>();
  let forecastAfter = forecastBefore;

  for (const candidate of candidates) {
    if (forecastAfter >= target) break;
    removed.add(candidate.id);
    // A dropped routine child must not keep its parent's aggregate alive, so
    // we project over the surviving rows rather than zeroing the delta.
    const survivors = input.items.filter(
      (item) => !removed.has(item.id) && !(item.parentId && removed.has(item.parentId)),
    );
    // No "did this help?" guard: once the projection is clamped at 0 the day is
    // over-drained by definition, and dropping the heaviest load is exactly the
    // right move even when the number does not move yet.
    removeIds.push(candidate.id);
    forecastAfter = project(survivors);
  }

  const reachedTarget = forecastAfter >= target;
  const recoveryDelta = input.recoveryDelta ?? 0;
  const recoveryCount =
    reachedTarget || recoveryDelta <= 0
      ? 0
      : Math.min(MAX_RECOVERY_ROWS, Math.ceil((target - forecastAfter) / recoveryDelta));

  return { removeIds, forecastBefore, forecastAfter, target, reachedTarget, recoveryCount };
}
