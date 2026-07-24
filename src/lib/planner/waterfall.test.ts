import { describe, expect, it } from "vitest";

import type { PlannerQueueItem } from "@/types/elija";
import {
  computeWaterfall,
  getChildRows,
  getEffectiveDayStart,
  type WaterfallRow,
} from "@/lib/planner/waterfall";

function item(partial: Partial<PlannerQueueItem> & { id: string; position: number }): PlannerQueueItem {
  return {
    id: partial.id,
    plannedDayItemId: partial.id,
    conceptId: partial.id,
    label: partial.label ?? partial.id,
    symbol: partial.symbol ?? "□",
    status: "later",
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

describe("waterfall — dynamic day-start (Bug 1)", () => {
  it("does NOT emit a leading gap before the first fixed item at 06:30", () => {
    const items = [
      item({ id: "a", position: 0, label: "Aufstehen", startTime: "06:30", startTimeIsFixed: true, estimatedDurationMinutes: 5 }),
      item({ id: "b", position: 1, label: "Routine", estimatedDurationMinutes: 10 }),
    ];
    const nodes = computeWaterfall(items);
    expect(nodes.find((n) => n.kind === "gap")).toBeUndefined();
    expect(nodes[0]).toMatchObject({ kind: "item", computedStart: "06:30", computedEnd: "06:35" });
    expect(nodes[1]).toMatchObject({ kind: "item", computedStart: "06:35", computedEnd: "06:45" });
  });

  it("auto-anchors cursor to first item's non-fixed startTime", () => {
    const items = [
      item({ id: "a", position: 0, startTime: "08:00", estimatedDurationMinutes: 15 }),
      item({ id: "b", position: 1, estimatedDurationMinutes: 10 }),
    ];
    const nodes = computeWaterfall(items);
    expect(nodes[0]).toMatchObject({ kind: "item", computedStart: "08:00", computedEnd: "08:15" });
    expect(nodes[1]).toMatchObject({ computedStart: "08:15", computedEnd: "08:25" });
  });

  it("still emits gaps BETWEEN fixed anchors mid-day", () => {
    const items = [
      item({ id: "a", position: 0, startTime: "06:30", startTimeIsFixed: true, estimatedDurationMinutes: 10 }),
      item({ id: "b", position: 1, startTime: "09:00", startTimeIsFixed: true, estimatedDurationMinutes: 30 }),
    ];
    const nodes = computeWaterfall(items);
    const gaps = nodes.filter((n) => n.kind === "gap");
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toMatchObject({ kind: "gap", start: "06:40", end: "09:00" });
  });

  it("emits the leading gap when caller explicitly disables suppression", () => {
    const items = [
      item({ id: "a", position: 0, startTime: "06:30", startTimeIsFixed: true, estimatedDurationMinutes: 5 }),
    ];
    const nodes = computeWaterfall(items, { dayStart: "06:00", suppressLeadingGap: false });
    expect(nodes[0]).toMatchObject({ kind: "gap", start: "06:00", end: "06:30" });
  });
});

describe("waterfall — child inheritance (Bug 2)", () => {
  it("children inherit parent's fixed start via dayStart pass-through", () => {
    const children = [
      item({ id: "c1", position: 0, label: "Anziehen", parentItemId: "p", estimatedDurationMinutes: 5 }),
      item({ id: "c2", position: 1, label: "Zähne putzen", parentItemId: "p", estimatedDurationMinutes: 1 }),
      item({ id: "c3", position: 2, label: "Hände waschen", parentItemId: "p", estimatedDurationMinutes: 15 }),
    ];
    const rows = computeWaterfall(children, { flat: true, dayStart: "06:35" });
    expect(rows[0]).toMatchObject({ computedStart: "06:35", computedEnd: "06:40" });
    expect(rows[1]).toMatchObject({ computedStart: "06:40", computedEnd: "06:41" });
    expect(rows[2]).toMatchObject({ computedStart: "06:41", computedEnd: "06:56" });
  });

  it("getChildRows is the single helper for routine drawers", () => {
    const items = [
      item({ id: "p", position: 0, isRoutine: true, startTime: "06:35", startTimeIsFixed: true, estimatedDurationMinutes: 30 }),
      item({ id: "c1", position: 1, parentItemId: "p", estimatedDurationMinutes: 5 }),
      item({ id: "c2", position: 2, parentItemId: "p", estimatedDurationMinutes: 1 }),
    ];
    const rows = getChildRows(items, "p", "06:35");
    expect(rows.map((r) => r.computedStart)).toEqual(["06:35", "06:40"]);
    expect(rows.map((r) => r.computedEnd)).toEqual(["06:40", "06:41"]);
  });
});

describe("waterfall — getEffectiveDayStart (AI guardrail)", () => {
  it("returns the first top-level item's start time", () => {
    const items = [
      item({ id: "a", position: 0, startTime: "07:15", startTimeIsFixed: true }),
      item({ id: "b", position: 1, startTime: "09:00" }),
    ];
    expect(getEffectiveDayStart(items)).toBe("07:15");
  });

  it("skips children when deriving the day start", () => {
    const items = [
      item({ id: "c", position: 0, parentItemId: "p", startTime: "05:00" }),
      item({ id: "p", position: 1, startTime: "07:30" }),
    ];
    expect(getEffectiveDayStart(items)).toBe("07:30");
  });

  it("returns null for an empty list", () => {
    expect(getEffectiveDayStart([])).toBeNull();
  });
});

describe("waterfall — Split Today (Zone 1 frozen past + Zone 2 fluid future)", () => {
  const NOW_10_00 = 10 * 60; // 600

  it("Zone 1 freeze — past row B keeps its stored 08:15 start when sibling A is removed", () => {
    // Sibling A (08:00–08:15) was deleted/completed; only B remains.
    // v4: past anchors must be fixed to keep their stored wall-clock.
    const items = [
      item({
        id: "b",
        position: 0,
        startTime: "08:15",
        endTime: "08:30",
        startTimeIsFixed: true,
        estimatedDurationMinutes: 15,
      }),
    ];
    const nodes = computeWaterfall(items, { dayClass: "today", nowMin: NOW_10_00 });
    expect(nodes[0]).toMatchObject({
      kind: "item",
      computedStart: "08:15",
      computedEnd: "08:30",
      frozen: true,
    });
  });


  it("Zone 2 fluid — future rows without stored start still cascade and shift up when sibling is removed", () => {
    const itemsWithC = [
      item({ id: "c", position: 0, estimatedDurationMinutes: 30 }),
      item({ id: "d", position: 1, estimatedDurationMinutes: 30 }),
    ];
    const nodesWithC = computeWaterfall(itemsWithC, {
      dayClass: "today",
      nowMin: NOW_10_00,
    });
    expect(nodesWithC[1]).toMatchObject({ computedStart: "10:30", frozen: false });

    // Remove C → D cascades up to the boundary (10:00), not its old slot.
    const itemsWithoutC = [item({ id: "d", position: 0, estimatedDurationMinutes: 30 })];
    const nodesWithoutC = computeWaterfall(itemsWithoutC, {
      dayClass: "today",
      nowMin: NOW_10_00,
    });
    expect(nodesWithoutC[0]).toMatchObject({ computedStart: "10:00", frozen: false });
  });

  it("no past GapRow — window fully behind nowMin is silently dropped", () => {
    const items = [
      item({
        id: "past",
        position: 0,
        startTime: "08:00",
        endTime: "08:15",
        estimatedDurationMinutes: 15,
      }),
      item({
        id: "future",
        position: 1,
        startTime: "09:00",
        startTimeIsFixed: true,
        estimatedDurationMinutes: 30,
      }),
    ];
    const nodes = computeWaterfall(items, { dayClass: "today", nowMin: NOW_10_00 });
    const gaps = nodes.filter((n) => n.kind === "gap");
    expect(gaps).toHaveLength(0);
  });

  it("boundary gap is clipped to nowMin (not stored gapStart)", () => {
    const items = [
      item({
        id: "past",
        position: 0,
        startTime: "08:00",
        endTime: "08:15",
        startTimeIsFixed: true,
        estimatedDurationMinutes: 15,
      }),
      item({
        id: "later",
        position: 1,
        startTime: "11:00",
        startTimeIsFixed: true,
        estimatedDurationMinutes: 30,
      }),
    ];
    const nodes = computeWaterfall(items, { dayClass: "today", nowMin: NOW_10_00 });
    const gap = nodes.find((n) => n.kind === "gap");
    expect(gap).toMatchObject({ kind: "gap", start: "10:00", end: "11:00" });
  });

  it("boundary row (storedStart < nowMin < storedEnd) stays mutable and anchors the next row", () => {
    const items = [
      item({
        id: "active",
        position: 0,
        startTime: "09:45",
        endTime: "10:30",
        startTimeIsFixed: true,
        estimatedDurationMinutes: 45,
      }),
      item({ id: "next", position: 1, estimatedDurationMinutes: 20 }),
    ];
    const nodes = computeWaterfall(items, { dayClass: "today", nowMin: NOW_10_00 });
    expect(nodes[0]).toMatchObject({
      kind: "item",
      computedStart: "09:45",
      computedEnd: "10:30",
      frozen: false,
    });
    expect(nodes[1]).toMatchObject({
      kind: "item",
      computedStart: "10:30",
      computedEnd: "10:50",
      frozen: false,
    });
  });


  it("dayClass:'future' regression — same fixture keeps original fluid + gap behavior", () => {
    const items = [
      item({
        id: "past",
        position: 0,
        startTime: "08:00",
        endTime: "08:15",
        estimatedDurationMinutes: 15,
      }),
      item({
        id: "later",
        position: 1,
        startTime: "11:00",
        startTimeIsFixed: true,
        estimatedDurationMinutes: 30,
      }),
    ];
    const futureNodes = computeWaterfall(items, { dayClass: "future" });
    const gap = futureNodes.find((n) => n.kind === "gap");
    // Future-day mode: gap reflects the ORIGINAL cursor position (08:15), no nowMin clipping.
    expect(gap).toMatchObject({ kind: "gap", start: "08:15", end: "11:00" });
    const itemNodes = futureNodes.filter((n) => n.kind === "item") as WaterfallRow[];
    expect(itemNodes.every((n) => n.frozen === false)).toBe(true);
  });

  it("two completed Zone-1 rows do not let a Zone-2 row back-fill into the past", () => {
    // Stored: 08:00–08:15, 08:15–08:30 (both fixed/completed) + later 11:00 fixed.
    // v4: past anchors must be fixed to keep their stored wall-clock.
    const items = [
      item({ id: "p1", position: 0, startTime: "08:00", endTime: "08:15", startTimeIsFixed: true, estimatedDurationMinutes: 15 }),
      item({ id: "p2", position: 1, startTime: "08:15", endTime: "08:30", startTimeIsFixed: true, estimatedDurationMinutes: 15 }),
      item({ id: "later", position: 2, startTime: "11:00", startTimeIsFixed: true, estimatedDurationMinutes: 30 }),
    ];
    const nodes = computeWaterfall(items, { dayClass: "today", nowMin: NOW_10_00 });
    const rows = nodes.filter((n) => n.kind === "item") as WaterfallRow[];
    expect(rows[0]).toMatchObject({ computedStart: "08:00", computedEnd: "08:15", frozen: true });
    expect(rows[1]).toMatchObject({ computedStart: "08:15", computedEnd: "08:30", frozen: true });
    // Only one gap, clipped at nowMin (no 08:30–11:00 back-fill gap in past).
    const gaps = nodes.filter((n) => n.kind === "gap");
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toMatchObject({ start: "10:00", end: "11:00" });
  });


  it("a past parent ROUTINE with fixed start is also marked frozen (Zone 1)", () => {
    const items = [
      item({
        id: "morning",
        position: 0,
        isRoutine: true,
        startTime: "06:35",
        endTime: "07:05",
        startTimeIsFixed: true,
        estimatedDurationMinutes: 30,
      }),
    ];
    const nodes = computeWaterfall(items, { dayClass: "today", nowMin: NOW_10_00 });
    expect(nodes[0]).toMatchObject({
      kind: "item",
      computedStart: "06:35",
      computedEnd: "07:05",
      frozen: true,
    });
  });

  it("v4.1 — trapped flexible BEFORE a past fixed anchor freezes (Zone 1c)", () => {
    // Source order: [flex Snack, fixed Dinner 18:00 (past)] at now=23:00.
    // The flexible row must stay in source order, render at the cursor's
    // natural position (NOT bumped to nowMin), and be marked frozen.
    const NOW_23_00 = 23 * 60;
    const items = [
      item({ id: "snack", position: 0, label: "Snack", estimatedDurationMinutes: 15 }),
      item({
        id: "dinner",
        position: 1,
        label: "Dinner",
        startTime: "18:00",
        endTime: "18:30",
        startTimeIsFixed: true,
        estimatedDurationMinutes: 30,
      }),
    ];
    const nodes = computeWaterfall(items, { dayClass: "today", nowMin: NOW_23_00 });
    // Trapped flexible: frozen, cursor flows from auto-start (first item's
    // own startTime is null → falls back to 06:00).
    expect(nodes[0]).toMatchObject({ kind: "item", frozen: true, isFixed: false });
    expect((nodes[0] as { computedStart: string }).computedStart).toBe("06:00");
    expect((nodes[0] as { computedEnd: string }).computedEnd).toBe("06:15");
    // Dinner stays frozen in Zone 1a with its stored window.
    expect(nodes[1]).toMatchObject({ kind: "item", frozen: true, computedStart: "18:00", computedEnd: "18:30" });
  });

  it("v4.1 — flexible AFTER the last past fixed anchor still seeds to nowMin", () => {
    const NOW_23_00 = 23 * 60;
    const items = [
      item({
        id: "dinner",
        position: 0,
        label: "Dinner",
        startTime: "18:00",
        endTime: "18:30",
        startTimeIsFixed: true,
        estimatedDurationMinutes: 30,
      }),
      item({ id: "snack", position: 1, label: "Late snack", estimatedDurationMinutes: 10 }),
    ];
    const nodes = computeWaterfall(items, { dayClass: "today", nowMin: NOW_23_00 });
    expect(nodes[0]).toMatchObject({ frozen: true, computedStart: "18:00" });
    // Cursor jumps to nowMin once we are past the last past-fixed anchor.
    expect(nodes[1]).toMatchObject({ frozen: false, computedStart: "23:00", computedEnd: "23:10" });
  });
});



describe("waterfall — v4.2 past-insertion idempotency", () => {
  const NOW_23_00 = 23 * 60;

  it("first flexible drop on an empty day at 23:00 anchors at nowMin, not 06:00", () => {
    const items = [item({ id: "x", position: 0, estimatedDurationMinutes: 15 })];
    const nodes = computeWaterfall(items, { dayClass: "today", nowMin: NOW_23_00 });
    expect(nodes).toHaveLength(1);
    expect(nodes[0]).toMatchObject({
      kind: "item",
      computedStart: "23:00",
      computedEnd: "23:15",
      frozen: false,
    });
  });

  it("three sequential flexible drops at 23:00 cascade from nowMin, none frozen", () => {
    const items = [
      item({ id: "a", position: 0, estimatedDurationMinutes: 15 }),
      item({ id: "b", position: 1, estimatedDurationMinutes: 10 }),
      item({ id: "c", position: 2, estimatedDurationMinutes: 5 }),
    ];
    const nodes = computeWaterfall(items, { dayClass: "today", nowMin: NOW_23_00 });
    const rows = nodes.filter((n): n is WaterfallRow => n.kind === "item");
    expect(rows.map((r) => r.computedStart)).toEqual(["23:00", "23:15", "23:25"]);
    expect(rows.map((r) => r.computedEnd)).toEqual(["23:15", "23:25", "23:30"]);
    expect(rows.every((r) => r.frozen === false)).toBe(true);
  });

  it("flexible row carrying a legacy non-fixed startTime '06:00' still anchors at nowMin in today-mode", () => {
    const items = [
      // Legacy row — startTime baked in but startTimeIsFixed=false. Engine
      // must treat it as fluid and bump the cursor to nowMin.
      item({ id: "legacy", position: 0, startTime: "06:00", estimatedDurationMinutes: 20 }),
      item({ id: "next", position: 1, estimatedDurationMinutes: 10 }),
    ];
    const nodes = computeWaterfall(items, { dayClass: "today", nowMin: NOW_23_00 });
    const rows = nodes.filter((n): n is WaterfallRow => n.kind === "item");
    expect(rows[0]).toMatchObject({ computedStart: "23:00", computedEnd: "23:20", frozen: false });
    expect(rows[1]).toMatchObject({ computedStart: "23:20", computedEnd: "23:30", frozen: false });
  });
});



describe("waterfall — Epic 3.1 midnight wrap", () => {
  it("wraps end time past 23:59 as next-day clock (modulo 1440)", () => {
    // Single 30 min flexible row started at 23:50 should end at 00:20.
    const items = [
      item({ id: "a", position: 0, startTime: "23:50", startTimeIsFixed: true, estimatedDurationMinutes: 30 }),
    ];
    const nodes = computeWaterfall(items);
    const row = nodes.find((n) => n.kind === "item") as WaterfallRow;
    expect(row.computedStart).toBe("23:50");
    expect(row.computedEnd).toBe("00:20");
  });

  it("cascading rows past midnight stay sorted and display wrapped times", () => {
    const items = [
      item({ id: "a", position: 0, startTime: "23:30", startTimeIsFixed: true, estimatedDurationMinutes: 30 }),
      item({ id: "b", position: 1, estimatedDurationMinutes: 15 }),
      item({ id: "c", position: 2, estimatedDurationMinutes: 10 }),
    ];
    const nodes = computeWaterfall(items);
    const rows = nodes.filter((n): n is WaterfallRow => n.kind === "item");
    expect(rows.map((r) => r.computedStart)).toEqual(["23:30", "00:00", "00:15"]);
    expect(rows.map((r) => r.computedEnd)).toEqual(["00:00", "00:15", "00:25"]);
  });
});
