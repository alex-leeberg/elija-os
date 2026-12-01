import { describe, expect, it } from "vitest";

import { mapLiveEventToNavigationAction, resolveLiveNavigationItem } from "./liveNavigationState";
import type { PlannerQueueItem } from "@/types/elija";

const row = (id: string, status: PlannerQueueItem["status"]): PlannerQueueItem => ({
  id,
  conceptId: `concept-${id}`,
  label: id,
  symbol: "circle",
  status,
  position: 0,
  updatedAt: "2026-10-05T10:00:00.000Z",
});

describe("live navigation state", () => {
  it("shows the explicit active row before any queued row", () => {
    expect(resolveLiveNavigationItem([row("next", "next"), row("now", "active")])?.id).toBe("now");
  });

  it("falls back to the first unfinished row and then to no activity", () => {
    expect(resolveLiveNavigationItem([row("next", "next")])?.id).toBe("next");
    expect(resolveLiveNavigationItem([{ ...row("done", "completed"), completedAt: "2026-10-05T10:01:00.000Z" }])).toBeNull();
  });

  it("never presents completed or vetoed rows as the live activity", () => {
    const completed = {
      ...row("done", "active"),
      completedAt: "2026-10-05T10:01:00.000Z",
    };
    const vetoed = {
      ...row("vetoed", "active"),
      vetoedAt: "2026-10-05T10:02:00.000Z",
    };
    const current = { ...row("current", "next"), position: 3 };
    expect(resolveLiveNavigationItem([completed, vetoed, current])?.id).toBe("current");
  });

  it("shows the first open child of the active routine", () => {
    const routine = { ...row("routine", "active"), isRoutine: true };
    const childA = { ...row("child-a", "later"), parentItemId: routine.id, position: 8 };
    const childB = { ...row("child-b", "later"), parentItemId: routine.id, position: 7 };
    expect(resolveLiveNavigationItem([routine, childA, childB])?.id).toBe("child-b");
  });

  it("advances to the next routine child after completion or veto", () => {
    const routine = { ...row("routine", "active"), isRoutine: true };
    const completed = {
      ...row("done", "completed"),
      parentItemId: routine.id,
      completedAt: "2026-10-05T10:01:00.000Z",
      position: 1,
    };
    const vetoed = { ...row("vetoed", "later"), parentItemId: routine.id, vetoedAt: "2026-10-05T10:02:00.000Z", position: 2 };
    const current = { ...row("current", "later"), parentItemId: routine.id, position: 3 };
    expect(resolveLiveNavigationItem([routine, completed, vetoed, current])?.id).toBe("current");
  });

  it("keeps the routine icon when it has no open child", () => {
    const routine = { ...row("routine", "active"), isRoutine: true };
    expect(resolveLiveNavigationItem([routine])?.id).toBe("routine");
  });

  it("maps pause, completion and removal without changing planner state", () => {
    expect(mapLiveEventToNavigationAction("child_pause")).toBe("paused");
    expect(mapLiveEventToNavigationAction("item_completed")).toBe("completed");
    expect(mapLiveEventToNavigationAction("item_removed")).toBe("removed");
    expect(mapLiveEventToNavigationAction("planned_item_deleted")).toBe("removed");
    expect(mapLiveEventToNavigationAction("reordered")).toBeNull();
  });
});
describe("live navigation regression: later routine child", () => {
  it("shows the open main row, not a later routine's first child", () => {
    const done = { ...row("garten", "completed"), completedAt: "2026-10-05T12:00:00.000Z", position: 40 };
    const ipad = { ...row("ipad", "next"), position: 50 };
    const evening = { ...row("abend", "later"), isRoutine: true, position: 110 };
    const teeth = { ...row("zaehne", "later"), parentItemId: "abend", position: 0 };
    expect(resolveLiveNavigationItem([teeth, done, evening, ipad])?.id).toBe("ipad");
    expect(resolveLiveNavigationItem([evening, ipad, teeth, done])?.id).toBe("ipad");
  });
});
