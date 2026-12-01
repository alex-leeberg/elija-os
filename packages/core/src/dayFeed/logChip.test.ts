import { describe, expect, it } from "vitest";

import {
  attachDayLogChips,
  belongsInHealthLogBox,
  dayLogChipsOfKind,
  groupDayLogChips,
  NUTRITION_LOG_KINDS,
  summarizeDayLogChips,
  type DayLogChip,
} from "./logChip";

const chip = (over: Partial<DayLogChip> & { id: string }): DayLogChip => ({
  kind: "food",
  source: "nutrition_log_entries",
  label: "Pizza",
  createdAt: "2026-09-13T12:00:00.000Z",
  ...over,
});

describe("attachDayLogChips", () => {
  const rows = [{ id: "lunch" }, { id: "walk" }];

  it("files an anchored entry under its card", () => {
    const result = attachDayLogChips(rows, [chip({ id: "a", plannedDayItemId: "lunch" })]);
    expect(result.byRow.get("lunch")?.map((c) => c.id)).toEqual(["a"]);
    expect(result.unanchored).toEqual([]);
  });

  it("keeps an entry without an anchor for the day boxes", () => {
    const result = attachDayLogChips(rows, [chip({ id: "a" })]);
    expect(result.byRow.size).toBe(0);
    expect(result.unanchored.map((c) => c.id)).toEqual(["a"]);
  });

  it("never invents a card for an anchor that is not on screen", () => {
    const result = attachDayLogChips(rows, [chip({ id: "a", plannedDayItemId: "gone" })]);
    expect(result.byRow.size).toBe(0);
    expect(result.unanchored.map((c) => c.id)).toEqual(["a"]);
  });

  it("orders the entries of one card oldest first", () => {
    const result = attachDayLogChips(rows, [
      chip({ id: "late", plannedDayItemId: "lunch", createdAt: "2026-09-13T12:30:00.000Z" }),
      chip({ id: "early", plannedDayItemId: "lunch", createdAt: "2026-09-13T12:05:00.000Z" }),
    ]);
    expect(result.byRow.get("lunch")?.map((c) => c.id)).toEqual(["early", "late"]);
  });

  it("collects one kind across every card for the day box", () => {
    const all = [
      chip({ id: "a", plannedDayItemId: "lunch" }),
      chip({ id: "b", kind: "weight", source: "health_observations", label: "Gewicht" }),
    ];
    expect(dayLogChipsOfKind(all, NUTRITION_LOG_KINDS).map((c) => c.id)).toEqual(["a"]);
  });
});

describe("groupDayLogChips", () => {
  const many = (count: number) =>
    Array.from({ length: count }, (_, i) => chip({ id: `c${i}` }));

  it("keeps a short log on one scrollable line", () => {
    expect(groupDayLogChips(many(2)).layout).toBe("rail");
    expect(groupDayLogChips(many(2)).collapsible).toBe(false);
    expect(groupDayLogChips(many(4)).collapsible).toBe(false);
  });

  it("offers to open up only when the log really bursts", () => {
    const group = groupDayLogChips(many(6));
    expect(group.layout).toBe("rail");
    expect(group.collapsible).toBe(true);
    expect(group.chips).toHaveLength(6);
  });

  it("shows every entry as a stack once expanded", () => {
    expect(groupDayLogChips(many(6), { expanded: true }).layout).toBe("stack");
    // A short log has nothing to expand, so it stays a single line.
    expect(groupDayLogChips(many(3), { expanded: true }).layout).toBe("rail");
  });
});


describe("day log boxes", () => {
  it("keeps family health entries and excludes imported vitals", () => {
    expect(
      belongsInHealthLogBox(
        chip({ id: "manual", kind: "weight", source: "health_observations", origin: "manual" }),
      ),
    ).toBe(true);
    expect(
      belongsInHealthLogBox(
        chip({ id: "watch", kind: "health", source: "health_observations", origin: "apple_health" }),
      ),
    ).toBe(false);
  });

  it("summarizes repeated foods while preserving every underlying row", () => {
    const result = summarizeDayLogChips([
      chip({ id: "a", label: "Pizza" }),
      chip({ id: "b", label: "pizza" }),
      chip({ id: "c", label: "Apfel" }),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ label: "pizza", count: 2 });
    expect(result[0]?.chips.map((row) => row.id)).toEqual(["a", "b"]);
  });
});

import { summarizeDayLogCounts } from "./logChip";

describe("summarizeDayLogCounts", () => {
  it("counts food and family health entries, skipping imported vitals", () => {
    const counts = summarizeDayLogCounts([
      chip({ id: "f1" }),
      chip({ id: "f2" }),
      chip({ id: "w", kind: "weight", source: "health_observations", origin: "manual" }),
      chip({ id: "hk", kind: "weight", source: "health_observations", origin: "apple_health" }),
    ]);
    expect(counts).toEqual({ food: 2, health: 1 });
  });
});

describe("attachDayLogChips · routine steps", () => {
  it("files an entry logged during a routine step at the routine card", () => {
    const result = attachDayLogChips(
      [{ id: "routine" }, { id: "step", parentItemId: "routine" }, { id: "bett" }],
      [chip({ id: "w", plannedDayItemId: "step" })],
    );
    expect(result.byRow.get("routine")?.map((c) => c.id)).toEqual(["w"]);
    expect(result.byRow.has("step")).toBe(false);
    expect(result.unanchored).toEqual([]);
  });

  it("walks nested steps up to the top-level card", () => {
    const result = attachDayLogChips(
      [{ id: "r" }, { id: "s1", parentItemId: "r" }, { id: "s2", parentItemId: "s1" }],
      [chip({ id: "x", plannedDayItemId: "s2" })],
    );
    expect(result.byRow.get("r")?.map((c) => c.id)).toEqual(["x"]);
  });
});
