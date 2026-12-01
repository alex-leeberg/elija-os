import { describe, expect, it } from "vitest";

import type { PlannerQueueItem } from "@/types/elija";
import {
  canRollbackOptimisticMutation,
  markItemCompleted,
  markRoutineCompleted,
  reconcilePendingQueue,
} from "./optimisticQueue";

const item = (id: string, status: PlannerQueueItem["status"] = "active"): PlannerQueueItem => ({
  id,
  conceptId: id,
  label: id,
  symbol: "□",
  status,
  position: status === "active" ? 0 : 1,
  updatedAt: "2026-09-13T09:00:00.000Z",
});

describe("optimistic planner queue", () => {
  it("keeps a parent row visible while changing it to completed", () => {
    const next = markItemCompleted([item("a"), item("b", "next")], "a", "2026-09-13T09:12:00.000Z");
    expect(next).toHaveLength(2);
    expect(next[0]).toMatchObject({ id: "a", status: "completed", completedAt: "2026-09-13T09:12:00.000Z" });
  });

  it("does not resurrect a locally completed item from a stale hydrate", () => {
    const result = reconcilePendingQueue(
      [item("a"), item("b", "next")],
      [{ kind: "complete", itemId: "a", expiresAt: 20_000 }],
      10_000,
    );
    expect(result.queue.map((row) => row.id)).toEqual(["b"]);
    expect(result.pending).toHaveLength(1);
  });

  it("clears a pending mutation once the server confirms it", () => {
    const result = reconcilePendingQueue(
      [item("b")],
      [{ kind: "veto", itemId: "a", expiresAt: 20_000 }],
      10_000,
    );
    expect(result.queue.map((row) => row.id)).toEqual(["b"]);
    expect(result.pending).toEqual([]);
  });

  it("lets the canonical row return after the reconciliation window expires", () => {
    const result = reconcilePendingQueue(
      [item("a"), item("b", "next")],
      [{ kind: "complete", itemId: "a", expiresAt: 9_000 }],
      10_000,
    );
    expect(result.queue.map((row) => row.id)).toEqual(["a", "b"]);
    expect(result.pending).toEqual([]);
  });

  it("marks a routine and all of its children completed in one optimistic episode", () => {
    const result = markRoutineCompleted(
      [
        { ...item("routine"), isRoutine: true },
        { ...item("step", "next"), parentItemId: "routine" },
        item("other", "later"),
      ],
      "routine",
      "2026-09-13T09:12:00.000Z",
    );
    expect(result.completedIds).toEqual(["routine", "step"]);
    expect(result.items.map((row) => row.status)).toEqual(["completed", "completed", "later"]);
  });

  it("never restores an old optimistic snapshot over a newer canonical day", () => {
    const start = { dayId: "day-a", revision: 4 };
    expect(canRollbackOptimisticMutation(start, start, true)).toBe(true);
    expect(canRollbackOptimisticMutation(start, { dayId: "day-a", revision: 5 }, true)).toBe(false);
    expect(canRollbackOptimisticMutation(start, { dayId: "day-b", revision: 1 }, true)).toBe(false);
    expect(canRollbackOptimisticMutation(start, start, false)).toBe(false);
  });
});