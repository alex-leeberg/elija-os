import { describe, expect, it } from "vitest";

import type { PlannerQueueItem, SafeSpaceFallback } from "@/types/elija";
import { plannerReducer, type PlannerState } from "@/lib/planner/plannerEngine";

const fallback: SafeSpaceFallback = {
  id: "safe-space",
  label: "Rest",
  glyph: "⌂",
  updatedAt: new Date(0).toISOString(),
};

function makeItem(id: string, position: number, extra: Partial<PlannerQueueItem> = {}): PlannerQueueItem {
  return {
    id,
    plannedDayItemId: id,
    conceptId: id,
    label: id,
    symbol: "□",
    status: "later",
    position,
    daySegment: "morning",
    minDurationSeconds: 60,
    isLocked: false,
    source: "manual",
    updatedAt: new Date(0).toISOString(),
    ...extra,
  } as PlannerQueueItem;
}

function baseState(queue: PlannerQueueItem[], startedAt: number): PlannerState {
  return {
    queue,
    activeStartedAt: startedAt,
    safeSpaceFallback: fallback,
  };
}

describe("plannerReducer.hydrate — V2 timer continuity", () => {
  it("preserves activeStartedAt when active item id is unchanged across hydrate", () => {
    const initial = baseState([makeItem("a", 0), makeItem("b", 1)], 1_000_000);
    const next = plannerReducer(initial, {
      type: "hydrate",
      queue: [
        // Same active item id (a), but downstream changed (lock toggled)
        makeItem("a", 0, { isLocked: true }),
        makeItem("b", 1),
      ],
      safeSpaceFallback: fallback,
      now: 9_999_999,
      previousStartedAt: 1_000_000,
      previousActiveItemId: "a",
    });
    expect(next.activeStartedAt).toBe(1_000_000);
    expect(next.queue[0]?.id).toBe("a");
    expect(next.queue[0]?.isLocked).toBe(true);
  });

  it("resets activeStartedAt when the active item id changes", () => {
    const initial = baseState([makeItem("a", 0), makeItem("b", 1)], 1_000_000);
    const next = plannerReducer(initial, {
      type: "hydrate",
      queue: [makeItem("b", 0)], // 'a' was completed/removed
      safeSpaceFallback: fallback,
      now: 9_999_999,
      previousStartedAt: 1_000_000,
      previousActiveItemId: "a",
    });
    expect(next.activeStartedAt).toBe(9_999_999);
    expect(next.queue[0]?.id).toBe("b");
  });

  it("resets activeStartedAt on a fresh boot (no previous fields supplied)", () => {
    const initial = baseState([], 0);
    const next = plannerReducer(initial, {
      type: "hydrate",
      queue: [makeItem("a", 0)],
      safeSpaceFallback: fallback,
      now: 5_555_555,
    });
    expect(next.activeStartedAt).toBe(5_555_555);
  });
});

describe("plannerReducer optimistic card transitions", () => {
  it("promotes the next card immediately after completion", () => {
    const initial = baseState([makeItem("a", 0, { status: "active", minDurationSeconds: 0 }), makeItem("b", 1, { status: "next" })], 1_000);
    const next = plannerReducer(initial, { type: "completeActive", now: 2_000 });
    expect(next.queue.map((row) => row.id)).toEqual(["b"]);
    expect(next.queue[0]?.status).toBe("active");
  });

  it("replaces a vetoed card locally while preserving the rest of the queue", () => {
    const initial = baseState([makeItem("a", 0, { status: "active" }), makeItem("b", 1, { status: "next" })], 1_000);
    const next = plannerReducer(initial, {
      type: "replaceActive",
      item: makeItem("replacement", 0),
      now: 2_000,
    });
    expect(next.queue.map((row) => row.id)).toEqual(["replacement", "b"]);
    expect(next.queue.map((row) => row.status)).toEqual(["active", "next"]);
  });
});
