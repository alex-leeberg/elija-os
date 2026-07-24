import { describe, it, expect } from "vitest";

import { shapeQueueForKidView } from "./shapeQueueForKidView";
import type { PlannerQueueItem } from "@/types/elija";

function item(overrides: Partial<PlannerQueueItem>): PlannerQueueItem {
  return {
    id: overrides.id ?? "x",
    conceptId: overrides.conceptId ?? "c",
    label: overrides.label ?? "L",
    symbol: overrides.symbol ?? "□",
    status: overrides.status ?? "later",
    position: overrides.position ?? 0,
    updatedAt: overrides.updatedAt ?? "2026-05-20T00:00:00.000Z",
    ...overrides,
  };
}

describe("shapeQueueForKidView", () => {
  it("returns [] for empty input regardless of mode", () => {
    expect(shapeQueueForKidView([], "unpack")).toEqual([]);
    expect(shapeQueueForKidView([], "card")).toEqual([]);
  });

  it("unpack mode drops routine parents and keeps children flat", () => {
    const queue = [
      item({ id: "p1", isRoutine: true, position: 0, conceptId: "schule", label: "Schule" }),
      item({ id: "c1", parentItemId: "p1", position: 1, conceptId: "wake", label: "Aufwachen" }),
      item({ id: "c2", parentItemId: "p1", position: 2, conceptId: "teeth", label: "Zähne" }),
      item({ id: "n1", position: 3, conceptId: "lunch", label: "Mittag" }),
    ];

    const shaped = shapeQueueForKidView(queue, "unpack");

    expect(shaped.map((it) => it.id)).toEqual(["c1", "c2", "n1"]);
    expect(shaped.every((it) => it.parentItemId === null)).toBe(true);
    expect(shaped[0].status).toBe("active");
    expect(shaped[1].status).toBe("next");
    expect(shaped[2].status).toBe("later");
    expect(shaped.map((it) => it.position)).toEqual([0, 1, 2]);
  });

  it("card mode drops children and attaches them as routineChildren on the parent", () => {
    const queue = [
      item({
        id: "p1",
        isRoutine: true,
        position: 0,
        conceptId: "schule",
        label: "Schule",
        routineColor: "blue",
      }),
      item({ id: "c1", parentItemId: "p1", position: 1, conceptId: "wake", label: "Aufwachen", symbol: "🌅" }),
      item({ id: "c2", parentItemId: "p1", position: 2, conceptId: "teeth", label: "Zähne", symbol: "🪥" }),
      item({ id: "n1", position: 3, conceptId: "lunch", label: "Mittag" }),
    ];

    const shaped = shapeQueueForKidView(queue, "card");

    expect(shaped.map((it) => it.id)).toEqual(["p1", "n1"]);
    expect(shaped[0].routineChildren).toEqual([
      { conceptId: "wake", label: "Aufwachen", symbol: "🌅" },
      { conceptId: "teeth", label: "Zähne", symbol: "🪥" },
    ]);
    expect(shaped[0].routineColor).toBe("blue");
    expect(shaped[0].status).toBe("active");
    expect(shaped[1].status).toBe("next");
  });

  it("card mode caps thumbnails at 6", () => {
    const queue = [
      item({ id: "p1", isRoutine: true, position: 0 }),
      ...Array.from({ length: 10 }, (_, i) =>
        item({ id: `c${i}`, parentItemId: "p1", position: 1 + i, conceptId: `c${i}` }),
      ),
    ];
    const shaped = shapeQueueForKidView(queue, "card");
    expect(shaped).toHaveLength(1);
    expect(shaped[0].routineChildren).toHaveLength(6);
    expect(shaped[0].routineChildren?.map((c) => c.conceptId)).toEqual([
      "c0",
      "c1",
      "c2",
      "c3",
      "c4",
      "c5",
    ]);
  });

  it("card mode leaves a routine parent with NO live children as a plain parent", () => {
    const queue = [item({ id: "p1", isRoutine: true, position: 0 })];
    const shaped = shapeQueueForKidView(queue, "card");
    expect(shaped[0].routineChildren).toBeUndefined();
  });

  it("card mode bubbles a locked child's lock up to the parent", () => {
    const queue = [
      item({ id: "p1", isRoutine: true, position: 0, isLocked: false }),
      item({ id: "c1", parentItemId: "p1", position: 1, isLocked: true }),
      item({ id: "c2", parentItemId: "p1", position: 2, isLocked: false }),
    ];
    const shaped = shapeQueueForKidView(queue, "card");
    expect(shaped).toHaveLength(1);
    expect(shaped[0].id).toBe("p1");
    expect(shaped[0].isLocked).toBe(true);
  });

  it("card mode keeps parent unlocked when no child is locked", () => {
    const queue = [
      item({ id: "p1", isRoutine: true, position: 0 }),
      item({ id: "c1", parentItemId: "p1", position: 1 }),
    ];
    const shaped = shapeQueueForKidView(queue, "card");
    expect(shaped[0].isLocked).toBeFalsy();
  });

  it("orphan child (parent missing) is dropped in card mode", () => {
    const queue = [
      item({ id: "n1", position: 0 }),
      item({ id: "c1", parentItemId: "ghost", position: 1 }),
    ];
    const shaped = shapeQueueForKidView(queue, "card");
    expect(shaped.map((it) => it.id)).toEqual(["n1"]);
  });

  it("orphan child is kept in unpack mode (becomes a normal activity)", () => {
    const queue = [
      item({ id: "n1", position: 0 }),
      item({ id: "c1", parentItemId: "ghost", position: 1 }),
    ];
    const shaped = shapeQueueForKidView(queue, "unpack");
    expect(shaped.map((it) => it.id)).toEqual(["n1", "c1"]);
    expect(shaped[1].parentItemId).toBeNull();
  });

  it("completed rows keep status=completed but get re-positioned", () => {
    const queue = [
      item({ id: "a", position: 0, status: "completed" }),
      item({ id: "b", position: 1, status: "active" }),
      item({ id: "c", position: 2, status: "later" }),
    ];
    const shaped = shapeQueueForKidView(queue, "unpack");
    expect(shaped.map((it) => [it.id, it.status])).toEqual([
      ["a", "completed"],
      ["b", "active"],
      ["c", "next"],
    ]);
  });

  it("is order-deterministic regardless of input ordering", () => {
    const a = [
      item({ id: "1", position: 2 }),
      item({ id: "2", position: 0 }),
      item({ id: "3", position: 1 }),
    ];
    const b = [
      item({ id: "2", position: 0 }),
      item({ id: "3", position: 1 }),
      item({ id: "1", position: 2 }),
    ];
    expect(shapeQueueForKidView(a, "unpack").map((it) => it.id)).toEqual(
      shapeQueueForKidView(b, "unpack").map((it) => it.id),
    );
  });
});

const describe2 = describe;
const it2 = it;
const expect2 = expect;

describe2("shapeQueueForKidView — unpack lock inheritance (Bug 3 V2)", () => {
  it2("locked routine parent propagates isLocked to all flattened children", () => {
    const items = [
      { id: "p", conceptId: "morning", label: "Morning", symbol: "🌅", status: "active" as const, position: 0, updatedAt: "x", isRoutine: true, isLocked: true },
      { id: "c1", conceptId: "brush", label: "Brush", symbol: "🦷", status: "later" as const, position: 1, updatedAt: "x", parentItemId: "p" },
      { id: "c2", conceptId: "dress", label: "Dress", symbol: "👕", status: "later" as const, position: 2, updatedAt: "x", parentItemId: "p" },
    ];
    const out = shapeQueueForKidView(items, "unpack");
    expect2(out.length).toBe(2);
    expect2(out.every((it) => it.isLocked === true)).toBe(true);
  });
});

describe("shapeQueueForKidView — V2 routine splice (Golden Rule + QUEUE-FIRST)", () => {
  it("PO fixture: past routines with children appended at end land at Index 0", () => {
    const queue = [
      item({ id: "p_morgen", isRoutine: true, position: 0, label: "Morgen Routine" }),
      item({ id: "p_schule", isRoutine: true, position: 1, label: "Schule" }),
      item({ id: "mittag", position: 2, label: "Mittag" }),
      item({ id: "haende", position: 3, label: "Hände waschen" }),
      item({ id: "schlaf", position: 4, label: "Mittagsschlaf" }),
      item({ id: "morgen_c1", parentItemId: "p_morgen", position: 5, label: "Aufwachen" }),
      item({ id: "morgen_c2", parentItemId: "p_morgen", position: 6, label: "Zähne" }),
      item({ id: "schule_c1", parentItemId: "p_schule", position: 7, label: "Anziehen" }),
      item({ id: "schule_c2", parentItemId: "p_schule", position: 8, label: "Rucksack" }),
    ];
    const shaped = shapeQueueForKidView(queue, "unpack");
    expect(shaped.map((it) => it.id)).toEqual([
      "morgen_c1",
      "morgen_c2",
      "schule_c1",
      "schule_c2",
      "mittag",
      "haende",
      "schlaf",
    ]);
    expect(shaped[0].status).toBe("active");
  });

  it("standalone before AND after a routine: children land in the parent slot", () => {
    const queue = [
      item({ id: "standA", position: 0 }),
      item({ id: "p1", isRoutine: true, position: 1 }),
      item({ id: "standB", position: 2 }),
      item({ id: "c1", parentItemId: "p1", position: 3 }),
      item({ id: "c2", parentItemId: "p1", position: 4 }),
    ];
    const shaped = shapeQueueForKidView(queue, "unpack");
    expect(shaped.map((it) => it.id)).toEqual(["standA", "c1", "c2", "standB"]);
  });

  it("Golden Rule: routine with zero live children emits nothing", () => {
    const queue = [
      item({ id: "p_empty", isRoutine: true, position: 0 }),
      item({ id: "next_standalone", position: 1 }),
    ];
    const shaped = shapeQueueForKidView(queue, "unpack");
    expect(shaped.map((it) => it.id)).toEqual(["next_standalone"]);
    expect(shaped.some((it) => it.isRoutine)).toBe(false);
  });

  it("mixed completed + uncompleted children keep relative order in the parent slot", () => {
    const queue = [
      item({ id: "p1", isRoutine: true, position: 0 }),
      item({ id: "stand", position: 1 }),
      item({ id: "c1", parentItemId: "p1", position: 2, status: "completed" }),
      item({ id: "c2", parentItemId: "p1", position: 3 }),
      item({ id: "c3", parentItemId: "p1", position: 4 }),
    ];
    const shaped = shapeQueueForKidView(queue, "unpack");
    expect(shaped.map((it) => it.id)).toEqual(["c1", "c2", "c3", "stand"]);
    expect(shaped[0].status).toBe("completed");
    expect(shaped[1].status).toBe("active");
    expect(shaped[2].status).toBe("next");
    expect(shaped[3].status).toBe("later");
  });

  it("locked routine parent: every spliced child inherits isLocked=true", () => {
    const queue = [
      item({ id: "p1", isRoutine: true, position: 0, isLocked: true }),
      item({ id: "stand", position: 1, isLocked: false }),
      item({ id: "c1", parentItemId: "p1", position: 2, isLocked: false }),
      item({ id: "c2", parentItemId: "p1", position: 3, isLocked: false }),
    ];
    const shaped = shapeQueueForKidView(queue, "unpack");
    expect(shaped.map((it) => [it.id, it.isLocked])).toEqual([
      ["c1", true],
      ["c2", true],
      ["stand", false],
    ]);
  });

  it("orphan child (parent missing from queue) is kept as standalone in unpack", () => {
    const queue = [
      item({ id: "stand", position: 0 }),
      item({ id: "orphan", parentItemId: "ghost", position: 1 }),
    ];
    const shaped = shapeQueueForKidView(queue, "unpack");
    expect(shaped.map((it) => it.id)).toEqual(["stand", "orphan"]);
    expect(shaped[1].parentItemId).toBeNull();
  });

  it("card mode regression: PO fixture unchanged (parents kept, thumbnails attached)", () => {
    const queue = [
      item({ id: "p_morgen", isRoutine: true, position: 0, label: "Morgen" }),
      item({ id: "stand", position: 1, label: "Mittag" }),
      item({ id: "c1", parentItemId: "p_morgen", position: 2, label: "Aufwachen", symbol: "🌅", conceptId: "wake" }),
      item({ id: "c2", parentItemId: "p_morgen", position: 3, label: "Zähne", symbol: "🪥", conceptId: "teeth" }),
    ];
    const shaped = shapeQueueForKidView(queue, "card");
    expect(shaped.map((it) => it.id)).toEqual(["p_morgen", "stand"]);
    expect(shaped[0].routineChildren).toHaveLength(2);
    expect(shaped[0].routineChildren?.map((c) => c.conceptId)).toEqual(["wake", "teeth"]);
  });

  // Epic 2 — Kid View Invariant: per-concept admin tint MUST NOT leak.
  // `conceptColor` is sourced from `activity_concepts.color` and is used
  // ONLY in Admin/Parent surfaces (Plan, Live, Mobile Drawer). The Kid
  // View renderer must never see it, regardless of mode.
  it("strips conceptColor from every emitted item (unpack mode)", () => {
    const queue = [
      item({ id: "a", position: 0, conceptColor: "pink" }),
      item({ id: "p", isRoutine: true, position: 1, conceptColor: "mint" }),
      item({ id: "c", parentItemId: "p", position: 2, conceptColor: "peach" }),
      item({ id: "b", position: 3, conceptColor: "lavender" }),
    ];
    const shaped = shapeQueueForKidView(queue, "unpack");
    expect(shaped.length).toBeGreaterThan(0);
    for (const it of shaped) {
      expect(it.conceptColor ?? null).toBeNull();
    }
  });

  it("strips conceptColor from every emitted item (card mode)", () => {
    const queue = [
      item({ id: "p", isRoutine: true, position: 0, conceptColor: "mint", routineColor: "mint" }),
      item({ id: "c", parentItemId: "p", position: 1, conceptColor: "peach" }),
      item({ id: "s", position: 2, conceptColor: "blue" }),
    ];
    const shaped = shapeQueueForKidView(queue, "card");
    expect(shaped.length).toBeGreaterThan(0);
    for (const it of shaped) {
      expect(it.conceptColor ?? null).toBeNull();
    }
    // Routine color (kid-facing card background) is preserved — only the
    // admin-only per-concept tint is stripped.
    const parent = shaped.find((it) => it.id === "p");
    expect(parent?.routineColor).toBe("mint");
  });
});
