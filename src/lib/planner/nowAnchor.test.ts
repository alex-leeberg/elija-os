import { describe, expect, it } from "vitest";

import type { PlannerQueueItem } from "@/types/elija";
import {
  resolveNowAnchor,
  resolveTimelineVisualState,
  rowIsVisuallyPast,
} from "@/lib/planner/nowAnchor";
import type { GapRow, WaterfallNode, WaterfallRow } from "@/lib/planner/waterfall";

function makeItem(
  partial: Partial<PlannerQueueItem> & { id: string; position: number },
): PlannerQueueItem {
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

function row(
  id: string,
  computedStart: string,
  computedEnd: string,
  opts?: {
    isFixed?: boolean;
    frozen?: boolean;
    status?: PlannerQueueItem["status"];
    position?: number;
  },
): WaterfallRow {
  return {
    kind: "item",
    item: makeItem({
      id,
      position: opts?.position ?? 0,
      status: opts?.status,
      startTimeIsFixed: opts?.isFixed ?? false,
    }),
    computedStart,
    computedEnd,
    isFixed: opts?.isFixed ?? false,
    frozen: opts?.frozen ?? false,
  };
}

function gap(start: string, end: string, insertAt: number): GapRow {
  return {
    kind: "gap",
    start,
    end,
    durationMinutes: 0,
    insertAt,
  };
}

// ── rowIsVisuallyPast ──────────────────────────────────────────────────────

describe("rowIsVisuallyPast", () => {
  it("returns false when nowMin is null", () => {
    const r = row("a", "08:00", "08:30");
    expect(rowIsVisuallyPast(r, null)).toBe(false);
  });

  it("returns true for a completed flexible row", () => {
    const r = row("a", "08:00", "08:30", { status: "completed" });
    expect(rowIsVisuallyPast(r, 17 * 60)).toBe(true);
  });

  it("returns true for a completed fixed row in the past", () => {
    const r = row("a", "08:00", "08:30", { status: "completed", isFixed: true });
    expect(rowIsVisuallyPast(r, 17 * 60)).toBe(true);
  });

  it("returns FALSE for an uncompleted flexible row whose computedEnd is before now (Holiday Queue regression)", () => {
    const r = row("a", "08:00", "08:30");
    expect(rowIsVisuallyPast(r, 17 * 60)).toBe(false);
  });

  it("returns true for an uncompleted fixed (pinned) row that is in the past", () => {
    const r = row("a", "08:00", "08:30", { isFixed: true });
    expect(rowIsVisuallyPast(r, 17 * 60)).toBe(true);
  });

  it("returns false for an uncompleted fixed row that is still in the future", () => {
    const r = row("a", "18:00", "18:30", { isFixed: true });
    expect(rowIsVisuallyPast(r, 17 * 60)).toBe(false);
  });
});

describe("resolveTimelineVisualState", () => {
  it("gives the current episode priority over every quieter state", () => {
    expect(resolveTimelineVisualState({ isNow: true, isCompleted: true, isVetoed: false, isPast: true, isFrozen: true })).toBe("now");
  });

  it("treats completed and vetoed rows as the recorded day", () => {
    expect(resolveTimelineVisualState({ isNow: false, isCompleted: true, isVetoed: false, isPast: false, isFrozen: false })).toBe("done");
    expect(resolveTimelineVisualState({ isNow: false, isCompleted: false, isVetoed: true, isPast: false, isFrozen: false })).toBe("done");
  });

  it("separates past and future without changing interaction state", () => {
    expect(resolveTimelineVisualState({ isNow: false, isCompleted: false, isVetoed: false, isPast: true, isFrozen: false })).toBe("past");
    expect(resolveTimelineVisualState({ isNow: false, isCompleted: false, isVetoed: false, isPast: false, isFrozen: false })).toBe("future");
  });
});

// ── resolveNowAnchor ───────────────────────────────────────────────────────

describe("resolveNowAnchor", () => {
  it("returns {-1, null} when nowMin is null", () => {
    const w: WaterfallNode[] = [row("a", "08:00", "08:30")];
    expect(resolveNowAnchor(w, null)).toEqual({ index: -1, itemId: null });
  });

  it("returns the first uncompleted row whose computedEnd >= now (pinned day, happy path)", () => {
    const w: WaterfallNode[] = [
      row("a", "07:00", "07:30", { isFixed: true, position: 0 }),
      row("b", "09:00", "09:30", { isFixed: true, position: 1 }),
      row("c", "12:00", "12:30", { isFixed: true, position: 2 }),
    ];
    expect(resolveNowAnchor(w, 8 * 60)).toEqual({ index: 1, itemId: "b" });
  });

  it("skips completed rows when searching for the live anchor", () => {
    const w: WaterfallNode[] = [
      row("a", "07:00", "07:30", { status: "completed", position: 0 }),
      row("b", "09:00", "09:30", { position: 1 }),
    ];
    expect(resolveNowAnchor(w, 8 * 60)).toEqual({ index: 1, itemId: "b" });
  });

  it("Holiday Queue fallback: when math ends before now, returns the FIRST uncompleted row, not the bottom", () => {
    const w: WaterfallNode[] = [
      row("a", "08:00", "08:30", { position: 0 }),
      row("b", "08:30", "09:00", { position: 1 }),
      row("c", "09:00", "10:00", { position: 2 }),
    ];
    expect(resolveNowAnchor(w, 17 * 60)).toEqual({ index: 0, itemId: "a" });
  });

  it("fallback skips completed rows and lands on the first uncompleted one", () => {
    const w: WaterfallNode[] = [
      row("a", "08:00", "08:30", { status: "completed", position: 0 }),
      row("b", "08:30", "09:00", { position: 1 }),
      row("c", "09:00", "10:00", { position: 2 }),
    ];
    expect(resolveNowAnchor(w, 17 * 60)).toEqual({ index: 1, itemId: "b" });
  });

  it("returns {-1, null} when every row is completed", () => {
    const w: WaterfallNode[] = [
      row("a", "08:00", "08:30", { status: "completed", position: 0 }),
      row("b", "08:30", "09:00", { status: "completed", position: 1 }),
    ];
    expect(resolveNowAnchor(w, 17 * 60)).toEqual({ index: -1, itemId: null });
  });

  it("ignores gap rows when computing the fallback", () => {
    const w: WaterfallNode[] = [
      gap("07:00", "08:00", 0),
      row("a", "08:00", "08:30", { position: 0 }),
    ];
    expect(resolveNowAnchor(w, 17 * 60)).toEqual({ index: 1, itemId: "a" });
  });

  it("pinned day fully in the past with one uncompleted tail returns the tail", () => {
    const w: WaterfallNode[] = [
      row("a", "07:00", "07:30", { isFixed: true, status: "completed", position: 0 }),
      row("b", "09:00", "09:30", { isFixed: true, status: "completed", position: 1 }),
      row("c", "10:00", "10:30", { position: 2 }),
    ];
    expect(resolveNowAnchor(w, 17 * 60)).toEqual({ index: 2, itemId: "c" });
  });
});

describe("rowIsVisuallyPast — Live fixed rows without stored end", () => {
  const live = (startTime: string, minutes: number): WaterfallRow => ({
    kind: "item",
    item: makeItem({ id: "f", position: 0, startTime, startTimeIsFixed: true, estimatedDurationMinutes: minutes }),
    computedStart: startTime,
    computedEnd: "",
    isFixed: true,
    frozen: false,
  });
  it("future fixed row with empty end is not past", () => {
    expect(rowIsVisuallyPast(live("14:30", 30), 12 * 60 + 15)).toBe(false);
  });
  it("fixed row whose start + duration is over is past", () => {
    expect(rowIsVisuallyPast(live("10:00", 30), 12 * 60)).toBe(true);
  });
});
