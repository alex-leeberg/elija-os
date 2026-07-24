import { describe, it, expect } from "vitest";
import type { PlannerQueueItem } from "@/types/elija";
import { plannerQueueSignature } from "./plannerQueueSignature";

function makeItem(overrides: Partial<PlannerQueueItem> = {}): PlannerQueueItem {
  return {
    id: "a",
    conceptId: "brush",
    label: "Brush teeth",
    symbol: "🦷",
    status: "active",
    position: 0,
    minDurationSeconds: 60,
    updatedAt: "2026-05-21T00:00:00.000Z",
    ...overrides,
  };
}

describe("plannerQueueSignature", () => {
  it("is stable when nothing relevant changes", () => {
    const q = [makeItem(), makeItem({ id: "b", position: 1, status: "next" })];
    expect(plannerQueueSignature(q)).toBe(plannerQueueSignature(q));
  });

  it("changes when isLocked flips on any row", () => {
    const before = [makeItem(), makeItem({ id: "b", position: 1, status: "next" })];
    const after = [makeItem(), makeItem({ id: "b", position: 1, status: "next", isLocked: true })];
    expect(plannerQueueSignature(before)).not.toBe(plannerQueueSignature(after));
  });

  it("changes when isRoutine flips", () => {
    const before = [makeItem()];
    const after = [makeItem({ isRoutine: true })];
    expect(plannerQueueSignature(before)).not.toBe(plannerQueueSignature(after));
  });

  it("changes when parentItemId changes", () => {
    const before = [makeItem({ parentItemId: null })];
    const after = [makeItem({ parentItemId: "parent-1" })];
    expect(plannerQueueSignature(before)).not.toBe(plannerQueueSignature(after));
  });

  it("changes when routineColor changes", () => {
    const before = [makeItem({ isRoutine: true, routineColor: "blue" })];
    const after = [makeItem({ isRoutine: true, routineColor: "pink" })];
    expect(plannerQueueSignature(before)).not.toBe(plannerQueueSignature(after));
  });

  it("changes when routineChildren count changes", () => {
    const before: PlannerQueueItem[] = [
      makeItem({ isRoutine: true, routineChildren: [{ conceptId: "x", label: "x", symbol: "x" }] }),
    ];
    const after: PlannerQueueItem[] = [
      makeItem({
        isRoutine: true,
        routineChildren: [
          { conceptId: "x", label: "x", symbol: "x" },
          { conceptId: "y", label: "y", symbol: "y" },
        ],
      }),
    ];
    expect(plannerQueueSignature(before)).not.toBe(plannerQueueSignature(after));
  });
});
