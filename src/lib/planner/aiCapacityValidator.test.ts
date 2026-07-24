import { describe, expect, it } from "vitest";

import type { DayCapacityMap } from "./waterfall";
import {
  buildCapacityBudgetBlock,
  totalFreeMinutes,
  validateAiPlanCapacity,
} from "./aiCapacityValidator";

function mkMap(segments: Array<Partial<DayCapacityMap["segments"][number]>>): DayCapacityMap {
  return {
    dayStartMin: 6 * 60,
    segments: segments.map((s, i) => ({
      fromMin: s.fromMin ?? 6 * 60,
      toMin: s.toMin ?? 12 * 60,
      anchorAfterId: s.anchorAfterId ?? null,
      capacityMin: s.capacityMin ?? 360,
      plannedMin: s.plannedMin ?? 0,
      freeMin: s.freeMin ?? 360,
      rows: s.rows ?? [],
    })),
  } as DayCapacityMap;
}

describe("totalFreeMinutes", () => {
  it("sums freeMin across all segments", () => {
    const map = mkMap([{ freeMin: 30 }, { freeMin: 90 }, { freeMin: 0 }]);
    expect(totalFreeMinutes(map)).toBe(120);
  });
});

describe("validateAiPlanCapacity — tail rejection", () => {
  it("accepts when proposal fits inside the free budget", () => {
    const map = mkMap([{ freeMin: 120 }]);
    const res = validateAiPlanCapacity(
      [{ minDurationSeconds: 1800 }, { minDurationSeconds: 1800 }], // 30 + 30 = 60m
      map,
    );
    expect(res.ok).toBe(true);
    expect(res.accepted).toHaveLength(2);
    expect(res.rejected).toHaveLength(0);
    expect(res.proposedMin).toBe(60);
    expect(res.freeBudgetMin).toBe(120);
  });

  it("rejects tail items when the proposal exceeds the budget", () => {
    const map = mkMap([{ freeMin: 60 }]);
    const res = validateAiPlanCapacity(
      [
        { minDurationSeconds: 1800 }, // 30m
        { minDurationSeconds: 1800 }, // 30m — fits exactly
        { minDurationSeconds: 1200 }, // 20m — overflow
        { minDurationSeconds: 600 }, //  10m — also rejected (tail-stop)
      ],
      map,
    );
    expect(res.ok).toBe(false);
    expect(res.accepted).toHaveLength(2);
    expect(res.rejected).toHaveLength(2);
    expect(res.proposedMin).toBe(90);
  });

  it("rejects everything when the budget is zero", () => {
    const map = mkMap([{ freeMin: 0 }]);
    const res = validateAiPlanCapacity([{ minDurationSeconds: 600 }], map);
    expect(res.ok).toBe(false);
    expect(res.accepted).toHaveLength(0);
    expect(res.rejected).toHaveLength(1);
  });

  it("treats missing/zero duration as 0 minutes (always fits)", () => {
    const map = mkMap([{ freeMin: 0 }]);
    const res = validateAiPlanCapacity(
      [{ minDurationSeconds: 0 }, { minDurationSeconds: 30 }],
      map,
    );
    // 0m item passes, 30s rounds up to 1m and overflows.
    expect(res.accepted).toEqual([{ minDurationSeconds: 0 }]);
    expect(res.rejected).toEqual([{ minDurationSeconds: 30 }]);
  });

  it("ceils sub-minute seconds (avoids silent under-counting)", () => {
    const map = mkMap([{ freeMin: 2 }]);
    const res = validateAiPlanCapacity(
      [{ minDurationSeconds: 61 }, { minDurationSeconds: 61 }], // 2 + 2 = 4m
      map,
    );
    expect(res.accepted).toHaveLength(1);
    expect(res.rejected).toHaveLength(1);
  });
});

describe("buildCapacityBudgetBlock", () => {
  it("renders one line per segment with from/to/free/planned/capacity", () => {
    const map = mkMap([
      { fromMin: 6 * 60, toMin: 9 * 60, capacityMin: 180, plannedMin: 30, freeMin: 150 },
      { fromMin: 10 * 60, toMin: 12 * 60, capacityMin: 120, plannedMin: 0, freeMin: 120 },
    ]);
    const block = buildCapacityBudgetBlock(map);
    expect(block).toContain("Total free budget across remaining segments: 270 minutes.");
    expect(block).toContain("1. 06:00–09:00  free=150m  planned=30m  capacity=180m");
    expect(block).toContain("2. 10:00–12:00  free=120m  planned=0m  capacity=120m");
  });

  it("handles a fully consumed day", () => {
    const map = mkMap([]);
    expect(buildCapacityBudgetBlock(map)).toContain("no capacity");
  });

  it("clamps a >=24:00 segment edge to 23:59 in the rendered block", () => {
    const map = mkMap([{ fromMin: 23 * 60 + 30, toMin: 24 * 60, freeMin: 30 }]);
    expect(buildCapacityBudgetBlock(map)).toContain("23:30–23:59");
  });
});
