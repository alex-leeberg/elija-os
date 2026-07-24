/**
 * v4 — Dynamic Queue engine tests.
 *
 * Covers the three behavioural changes that ship with the new architecture:
 *   1. Flexible rows never read `startTime` even if a legacy DB row carries
 *      one — only `startTimeIsFixed = true` rows act as anchors.
 *   2. `formatHHMM` never emits "24:00" — flexible rows that overflow the
 *      day clamp at 23:59.
 *   3. `getDayCapacityMap` reports remaining free minutes per segment so
 *      the AI cron paths can refuse over-budget drafts.
 */
import { describe, expect, it } from "vitest";

import type { PlannerQueueItem } from "@/types/elija";
import {
  computeWaterfall,
  formatHHMM,
  getDayCapacityMap,
} from "@/lib/planner/waterfall";

function item(partial: Partial<PlannerQueueItem> & { id: string; position: number }): PlannerQueueItem {
  return {
    id: partial.id,
    plannedDayItemId: partial.id,
    conceptId: partial.id,
    label: partial.label ?? partial.id,
    symbol: partial.symbol ?? "□",
    status: partial.status ?? "later",
    position: partial.position,
    daySegment: "morning",
    startTime: partial.startTime,
    endTime: partial.endTime,
    minDurationSeconds: partial.minDurationSeconds ?? 0,
    estimatedDurationMinutes: partial.estimatedDurationMinutes ?? undefined,
    startTimeIsFixed: partial.startTimeIsFixed ?? false,
    parentItemId: partial.parentItemId ?? null,
    isRoutine: partial.isRoutine ?? false,
    routineColor: null,
    isLocked: false,
    source: "manual",
    updatedAt: new Date().toISOString(),
  } as PlannerQueueItem;
}

describe("v4 — flexible rows ignore stored startTime", () => {
  it("a row with startTime but startTimeIsFixed=false flows from the cursor, NOT from its stored time", () => {
    const items = [
      item({ id: "anchor", position: 0, startTime: "08:00", startTimeIsFixed: true, estimatedDurationMinutes: 30 }),
      // Legacy row that still carries a stored startTime — engine must ignore it.
      item({ id: "legacy", position: 1, startTime: "23:50", startTimeIsFixed: false, estimatedDurationMinutes: 15 }),
    ];
    const nodes = computeWaterfall(items);
    expect(nodes[0]).toMatchObject({ kind: "item", computedStart: "08:00", computedEnd: "08:30" });
    // 'legacy' must cascade off 'anchor', NOT snap to 23:50.
    expect(nodes[1]).toMatchObject({ kind: "item", computedStart: "08:30", computedEnd: "08:45" });
  });

  it("Epic 3.1 — flexible rows past midnight wrap to next-day clock (no clamp)", () => {
    const items = [
      item({ id: "huge", position: 0, startTime: "23:30", startTimeIsFixed: true, estimatedDurationMinutes: 600 }),
    ];
    const nodes = computeWaterfall(items);
    // 23:30 + 600min = 09:30 next day (wrapped modulo 1440).
    expect((nodes[0] as { computedEnd: string }).computedEnd).toBe("09:30");
  });

  it("formatHHMM wraps past 24:00 modulo 1440 and floors negatives at 00:00", () => {
    expect(formatHHMM(24 * 60)).toBe("00:00");
    expect(formatHHMM(25 * 60)).toBe("01:00");
    expect(formatHHMM(-5)).toBe("00:00");
  });
});

describe("v4 — getDayCapacityMap (AI guardrail)", () => {
  it("splits the day into segments at fixed anchors and reports free minutes", () => {
    const items = [
      item({ id: "wake", position: 0, startTime: "06:30", startTimeIsFixed: true, estimatedDurationMinutes: 30 }),
      item({ id: "f1", position: 1, estimatedDurationMinutes: 45 }),
      item({ id: "school", position: 2, startTime: "08:00", startTimeIsFixed: true, estimatedDurationMinutes: 60 }),
      item({ id: "f2", position: 3, estimatedDurationMinutes: 20 }),
    ];
    const map = getDayCapacityMap(items);
    expect(map.dayStartMin).toBe(6 * 60 + 30); // 06:30
    // 3 segments: pre-wake (empty, dropped semantically since segStart=06:30),
    // wake→school (07:00→08:00 = 60 cap, 45 planned, 15 free), school→EOD.
    const wakeSeg = map.segments.find((s) => s.anchorAfterId === "school");
    expect(wakeSeg).toBeDefined();
    expect(wakeSeg!.capacityMin).toBe(60);
    expect(wakeSeg!.plannedMin).toBe(45);
    expect(wakeSeg!.freeMin).toBe(15);
    const tail = map.segments.find((s) => s.anchorAfterId === null);
    expect(tail).toBeDefined();
    expect(tail!.plannedMin).toBe(20);
    expect(tail!.freeMin).toBeGreaterThan(0);
  });

  it("flags zero free capacity when flexible rows fully fill a segment", () => {
    const items = [
      item({ id: "a", position: 0, startTime: "09:00", startTimeIsFixed: true, estimatedDurationMinutes: 1 }),
      item({ id: "f1", position: 1, estimatedDurationMinutes: 59 }),
      item({ id: "b", position: 2, startTime: "10:00", startTimeIsFixed: true, estimatedDurationMinutes: 1 }),
    ];
    const map = getDayCapacityMap(items);
    const seg = map.segments.find((s) => s.anchorAfterId === "b");
    expect(seg!.capacityMin).toBe(59); // 09:01 → 10:00
    expect(seg!.plannedMin).toBe(59);
    expect(seg!.freeMin).toBe(0);
  });


  it("clips fully-past segments and the boundary segment when nowMin is supplied", () => {
    const items = [
      item({ id: "morning", position: 0, startTime: "07:00", startTimeIsFixed: true, estimatedDurationMinutes: 30 }),
      item({ id: "lunch", position: 1, startTime: "12:00", startTimeIsFixed: true, estimatedDurationMinutes: 30 }),
    ];
    const NOON_30 = 12 * 60 + 30;
    const map = getDayCapacityMap(items, NOON_30);
    // Everything before lunch must be gone; tail segment clipped at nowMin.
    for (const seg of map.segments) {
      expect(seg.fromMin).toBeGreaterThanOrEqual(NOON_30);
    }
  });
});

describe("v4 — Zone-1 freeze keys on status, not stored startTime", () => {
  it("a completed FLEXIBLE row (no stored startTime) is still marked frozen in today-mode", () => {
    const NOW = 10 * 60; // 10:00
    const items = [
      item({ id: "done", position: 0, status: "completed", estimatedDurationMinutes: 15 }),
      item({ id: "next", position: 1, estimatedDurationMinutes: 30 }),
    ];
    const nodes = computeWaterfall(items, { dayClass: "today", nowMin: NOW, dayStart: "08:00" });
    expect(nodes[0]).toMatchObject({ kind: "item", frozen: true });
    // 'next' must be in the fluid zone, not frozen.
    expect(nodes[1]).toMatchObject({ kind: "item", frozen: false });
  });
});
