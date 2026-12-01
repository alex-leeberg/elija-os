import { describe, expect, it } from "vitest";

import type { PlannerQueueItem } from "@/types/elija";
import { getEstimatedDurationMinutes } from "@/lib/planner/waterfall";

/**
 * Regression guard for the "minutes are back" fix: the time rail falls back to
 * this estimate whenever the waterfall produced no clock times, so an estimate
 * of 0 would render an empty chip.
 */
function stub(partial: Partial<PlannerQueueItem>): PlannerQueueItem {
  return {
    estimatedDurationMinutes: null,
    minDurationSeconds: null,
    isRoutine: false,
    ...partial,
  } as PlannerQueueItem;
}

describe("getEstimatedDurationMinutes", () => {
  it("prefers the explicit estimate", () => {
    expect(getEstimatedDurationMinutes(stub({ estimatedDurationMinutes: 25 }))).toBe(25);
  });

  it("derives minutes from the minimum duration in seconds", () => {
    expect(getEstimatedDurationMinutes(stub({ minDurationSeconds: 300 }))).toBe(5);
    // Never rounds down to a zero-minute chip.
    expect(getEstimatedDurationMinutes(stub({ minDurationSeconds: 20 }))).toBe(1);
  });

  it("sums routine children when the routine itself carries no estimate", () => {
    const children = [
      stub({ estimatedDurationMinutes: 4 }),
      stub({ minDurationSeconds: 120 }),
    ];
    expect(getEstimatedDurationMinutes(stub({ isRoutine: true }), children)).toBe(6);
  });

  it("always returns a positive default, never zero", () => {
    expect(getEstimatedDurationMinutes(stub({}))).toBeGreaterThan(0);
    expect(getEstimatedDurationMinutes(stub({ isRoutine: true }), [])).toBeGreaterThan(0);
  });
});
