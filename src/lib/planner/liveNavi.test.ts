import { describe, expect, it } from "vitest";

import { liveNowTargetTop, liveStatusSlotIndex, resolveLiveNaviActions, resolveLiveNaviSections } from "./liveNavi";

describe("resolveLiveNaviActions", () => {
  it("keeps every available action visible on the current activity", () => {
    expect(
      resolveLiveNaviActions({
        visualState: "now",
        selected: false,
        readOnly: false,
        vetoed: false,
        canComplete: true,
        canRemove: true,
      }),
    ).toEqual({ showComplete: true, showEdit: true, showRemove: true });
  });

  it("does not invent unavailable completion or removal actions on the current activity", () => {
    expect(
      resolveLiveNaviActions({
        visualState: "now",
        selected: false,
        readOnly: false,
        vetoed: false,
        canComplete: false,
        canRemove: false,
      }),
    ).toEqual({ showComplete: false, showEdit: true, showRemove: false });
  });

  it("keeps future rows quiet until selected", () => {
    const base = {
      visualState: "future" as const,
      readOnly: false,
      vetoed: false,
      canComplete: true,
      canRemove: true,
    };
    expect(resolveLiveNaviActions({ ...base, selected: false })).toEqual({
      showComplete: false,
      showEdit: false,
      showRemove: false,
    });
    expect(resolveLiveNaviActions({ ...base, selected: true })).toEqual({
      showComplete: true,
      showEdit: true,
      showRemove: true,
    });
  });

  it("keeps every routine action visible when its stable disclosure selects it", () => {
    expect(
      resolveLiveNaviActions({
        visualState: "future",
        selected: true,
        readOnly: false,
        vetoed: false,
        canComplete: true,
        canRemove: true,
      }),
    ).toEqual({ showComplete: true, showEdit: true, showRemove: true });
  });

  it("never invents actions for read-only or vetoed protocol rows", () => {
    expect(
      resolveLiveNaviActions({
        visualState: "done",
        selected: true,
        readOnly: true,
        vetoed: false,
        canComplete: true,
        canRemove: true,
      }),
    ).toEqual({ showComplete: false, showEdit: false, showRemove: false });
    expect(
      resolveLiveNaviActions({
        visualState: "done",
        selected: true,
        readOnly: false,
        vetoed: true,
        canComplete: true,
        canRemove: true,
      }),
    ).toEqual({ showComplete: false, showEdit: false, showRemove: false });
  });
});

describe("liveNowTargetTop", () => {
  it("places Now below the cockpit on phones", () => {
    expect(liveNowTargetTop(84, 706)).toBeCloseTo(112.96);
  });

  it("caps the offset on tall screens", () => {
    expect(liveNowTargetTop(90, 1800)).toBe(160);
  });
});

describe("resolveLiveNaviSections", () => {
  it("marks both quiet section boundaries around a middle Now row", () => {
    expect(resolveLiveNaviSections(["past", "now", "future"], "now")).toEqual({
      beforeNowIndex: 1,
      afterNowIndex: 1,
    });
  });

  it("omits labels for empty zones and a missing Now row", () => {
    expect(resolveLiveNaviSections(["now", "future"], "now")).toEqual({
      beforeNowIndex: -1,
      afterNowIndex: 0,
    });
    expect(resolveLiveNaviSections(["past", "now"], "now")).toEqual({
      beforeNowIndex: 1,
      afterNowIndex: -1,
    });
    expect(resolveLiveNaviSections(["past"], null)).toEqual({
      beforeNowIndex: -1,
      afterNowIndex: -1,
    });
  });
});
import { liveRenderStartIndex, shouldRevealPast } from "./liveNavi";

describe("liveRenderStartIndex (Jetzt opens at top)", () => {
  const base = { liveToday: true, nested: false, revealed: false, nowNodeIndex: 4 };
  it("hides everything before Now on first open", () => {
    expect(liveRenderStartIndex(base)).toBe(4);
  });
  it("renders the full day once revealed, in plan mode, nested or without Now", () => {
    expect(liveRenderStartIndex({ ...base, revealed: true })).toBe(0);
    expect(liveRenderStartIndex({ ...base, liveToday: false })).toBe(0);
    expect(liveRenderStartIndex({ ...base, nested: true })).toBe(0);
    expect(liveRenderStartIndex({ ...base, nowNodeIndex: -1 })).toBe(0);
  });
});

describe("shouldRevealPast", () => {
  it("needs the top edge and a real pull", () => {
    expect(shouldRevealPast({ scrollTop: 0, pullDistancePx: 60 })).toBe(true);
    expect(shouldRevealPast({ scrollTop: 0, pullDistancePx: 20 })).toBe(false);
    expect(shouldRevealPast({ scrollTop: 300, pullDistancePx: 90 })).toBe(false);
  });
});

import { liveSectionCounts, nearestInsertGap } from "./liveNavi";

describe("liveSectionCounts", () => {
  const row = (id: string, status = "planned", extra: Record<string, unknown> = {}) => ({ id, status, ...extra });
  const day = [
    row("a", "completed"),
    row("b", "planned", { vetoedAt: "2026-10-08T08:00:00Z" }),
    row("now", "active"),
    row("r", "planned"),
    row("r1", "planned", { parentItemId: "r" }),
    row("r2", "planned", { parentItemId: "r" }),
    row("c", "planned"),
  ];
  it("counts closed rows before Now and open blocks after Now (routine = 1)", () => {
    expect(liveSectionCounts(day, "now")).toEqual({ before: 2, after: 2 });
  });
  it("completing Now moves one from Danach to Zuvor", () => {
    const next = day.map((r) => (r.id === "now" ? { ...r, status: "completed" } : r));
    expect(liveSectionCounts(next, "r")).toEqual({ before: 3, after: 1 });
  });
  it("vetoing Now counts like completing", () => {
    const next = day.map((r) => (r.id === "now" ? { ...r, vetoedAt: "x" } : r));
    expect(liveSectionCounts(next, "r")).toEqual({ before: 3, after: 1 });
  });
  it("deleting Now or a future row only lowers Danach", () => {
    expect(liveSectionCounts(day.filter((r) => r.id !== "now"), "r")).toEqual({ before: 2, after: 1 });
    expect(liveSectionCounts(day.filter((r) => r.id !== "c"), "now")).toEqual({ before: 2, after: 1 });
  });
  it("counts a row with a completion time as done even before its status syncs", () => {
    const next = day.map((r) => (r.id === "c" ? { ...r, completedAt: "x" } : r));
    expect(liveSectionCounts(next, "now")).toEqual({ before: 2, after: 1 });
  });
  it("is empty without Now", () => {
    expect(liveSectionCounts(day, null)).toEqual({ before: 0, after: 0 });
  });
});

describe("nearestInsertGap", () => {
  it("snaps to the gap closest to the reading line", () => {
    const gaps = [
      { afterItemId: "now", bottom: 120 },
      { afterItemId: "x", bottom: 190 },
      { afterItemId: "y", bottom: 260 },
    ];
    expect(nearestInsertGap(gaps, 200)).toBe("x");
    expect(nearestInsertGap(gaps, 0)).toBe("now");
    expect(nearestInsertGap([], 100)).toBeNull();
  });
});

describe("insertAlignScrollDelta", () => {
  it("adds the sticky toolbox ride so the row lands 8px under it", async () => {
    const { insertAlignScrollDelta } = await import("./liveNavi");
    // Measured on the plus tap: toolbox bottom 426, row top 628, toolbox 104px above its sticky top.
    expect(insertAlignScrollDelta({ slotTop: 628, toolboxBottom: 426, stickyGapPx: 104 })).toBe(298);
  });
  it("needs no ride once the toolbox is stuck", async () => {
    const { insertAlignScrollDelta } = await import("./liveNavi");
    expect(insertAlignScrollDelta({ slotTop: 434, toolboxBottom: 322, stickyGapPx: 0 })).toBe(104);
  });
  it("scrolls up without a ride when the row hides under the toolbox", async () => {
    const { insertAlignScrollDelta } = await import("./liveNavi");
    expect(insertAlignScrollDelta({ slotTop: 300, toolboxBottom: 322, stickyGapPx: 50 })).toBe(-30);
  });
});

describe("liveStatusSlotIndex", () => {
  it("keeps the bear's template status under the first activity even when Now moved on", () => {
    expect(liveStatusSlotIndex({ liveToday: true, nested: false, nowNodeIndex: 7, firstItemIndex: 0 })).toBe(0);
  });
  it("sits under 'Aufstehen' in the morning, when it is the Now", () => {
    expect(liveStatusSlotIndex({ liveToday: true, nested: false, nowNodeIndex: 0, firstItemIndex: 0 })).toBe(0);
  });
  it("falls back to the day's first activity without a Now", () => {
    expect(liveStatusSlotIndex({ liveToday: true, nested: false, nowNodeIndex: -1, firstItemIndex: 1 })).toBe(1);
    expect(liveStatusSlotIndex({ liveToday: true, nested: true, nowNodeIndex: 4, firstItemIndex: 1 })).toBe(1);
  });
});
