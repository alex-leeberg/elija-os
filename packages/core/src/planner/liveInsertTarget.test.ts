import { describe, expect, it } from "vitest";
import {
  createLiveInsertTarget,
  createSerialInsertQueue,
  shouldMagnetSnap,
  createLiveInsertTargetAfter,
  resolveLiveInsertIndex,
} from "./liveInsertTarget";

describe("live insert target", () => {
  it("reserves the slot after the active top-level row", () => {
    const rows = [
      { id: "done", status: "completed" },
      { id: "now", status: "active" },
      { id: "later" },
    ];
    const target = createLiveInsertTarget(rows);
    expect(target).toEqual({ afterItemId: "now", beforeItemId: "later" });
    expect(target && resolveLiveInsertIndex(rows, target)).toBe(2);
  });

  it("ignores routine children and follows the stable active row after a reorder", () => {
    const target = { afterItemId: "now", beforeItemId: "later" };
    const rows = [
      { id: "routine" },
      { id: "child", parentItemId: "routine" },
      { id: "inserted" },
      { id: "now", status: "active" },
      { id: "later" },
    ];
    expect(resolveLiveInsertIndex(rows, target)).toBe(3);
  });

  it("falls back before the next neighbour when the active row disappears", () => {
    const rows = [{ id: "done" }, { id: "later" }];
    expect(resolveLiveInsertIndex(rows, { afterItemId: "gone", beforeItemId: "later" })).toBe(1);
  });

  it("supports inserting after the final row", () => {
    const rows = [{ id: "now", status: "active" }];
    const target = createLiveInsertTarget(rows);
    expect(target).toEqual({ afterItemId: "now", beforeItemId: null });
    expect(target && resolveLiveInsertIndex(rows, target)).toBe(1);
  });

  it("honours the explicitly selected row when stale data has another active row", () => {
    const rows = [
      { id: "stale-active", status: "active" },
      { id: "chosen" },
      { id: "later" },
    ];
    expect(createLiveInsertTargetAfter(rows, "chosen")).toEqual({
      afterItemId: "chosen",
      beforeItemId: "later",
    });
  });

  it("survives a concurrent insert between the two anchor neighbours", () => {
    const target = { afterItemId: "now", beforeItemId: "later" };
    const changed = [{ id: "now" }, { id: "other-insert" }, { id: "later" }];
    expect(resolveLiveInsertIndex(changed, target)).toBe(1);
  });
});
import { advanceLiveInsertTarget, liveInsertWriteTarget } from "./liveInsertTarget";

describe("successive live inserts", () => {
  const rows = (ids: string[]) => ids.map((id) => ({ id, status: "planned" }));
  it("lands each insert before the originally next row, in click order", () => {
    const target = { afterItemId: "now", beforeItemId: "next" };
    expect(resolveLiveInsertIndex(rows(["now", "next"]), liveInsertWriteTarget(target))).toBe(1);
    // first insert synced, second click
    expect(resolveLiveInsertIndex(rows(["now", "n1", "next"]), liveInsertWriteTarget(target))).toBe(2);
    expect(advanceLiveInsertTarget(rows(["now", "n1", "next"]), target)).toEqual({ afterItemId: "n1", beforeItemId: "next" });
  });
  it("keeps appending at the end of the day", () => {
    const target = { afterItemId: "now", beforeItemId: null };
    expect(resolveLiveInsertIndex(rows(["now", "n1"]), liveInsertWriteTarget(target))).toBe(2);
    expect(advanceLiveInsertTarget(rows(["now", "n1"]), target).afterItemId).toBe("n1");
  });
});

import { clampInsertTargetToNow } from "./liveInsertTarget";
describe("clampInsertTargetToNow", () => {
  const rows = [{ id: "old", status: "completed" }, { id: "now", status: "active" }, { id: "next" }];
  it("moves the row behind the new Now when the old Now was completed", () => {
    expect(clampInsertTargetToNow(rows, { afterItemId: "old", beforeItemId: "now" }, "now")).toEqual({ afterItemId: "now", beforeItemId: "next" });
  });
  it("keeps a row that is already after Now", () => {
    const t = { afterItemId: "now", beforeItemId: "next" };
    expect(clampInsertTargetToNow(rows, t, "now")).toBe(t);
  });
});

describe("rapid insert queue", () => {
  it("writes ten fast taps strictly in click order", async () => {
    const enqueue = createSerialInsertQueue();
    const written: number[] = [];
    const jobs = Array.from({ length: 10 }, (_, i) =>
      enqueue(async () => {
        await new Promise((r) => setTimeout(r, (10 - i) * 2));
        written.push(i);
      }),
    );
    await Promise.all(jobs);
    expect(written).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it("a failure in the middle keeps the rest in order", async () => {
    const enqueue = createSerialInsertQueue();
    const written: number[] = [];
    const results = await Promise.allSettled([0, 1, 2].map((i) =>
      enqueue(async () => {
        if (i === 1) throw new Error("x");
        written.push(i);
      }),
    ));
    expect(written).toEqual([0, 2]);
    expect(results[1].status).toBe("rejected");
  });
  it("magnet ignores scrolling the parent did not cause and rests while saving", () => {
    const base = { userScrolled: true, pendingInserts: 0, dragging: false, dialogOpen: false };
    expect(shouldMagnetSnap(base)).toBe(true);
    expect(shouldMagnetSnap({ ...base, userScrolled: false })).toBe(false);
    expect(shouldMagnetSnap({ ...base, pendingInserts: 2 })).toBe(false);
  });
});

describe("preview swapped for the real row", () => {
  it("never falls back to right after Now while the original next row exists", () => {
    const target = { afterItemId: "temp-2", beforeItemId: "next" };
    const rows = [{ id: "now" }, { id: "n1" }, { id: "n2" }, { id: "next" }];
    expect(advanceLiveInsertTarget(rows, target).afterItemId).toBe("n2");
  });
});

describe("positionBeforeItem", () => {
  it("places three successive inserts before the same row in click order", async () => {
    const { positionBeforeItem } = await import("./liveInsertTarget");
    let rows = [
      { id: "now", position: 80 },
      { id: "x", position: 90 },
      { id: "y", position: 100 },
    ];
    for (const id of ["a", "b", "c"]) {
      const position = positionBeforeItem(rows, "x");
      expect(position).not.toBeNull();
      rows = [...rows, { id, position: position! }];
    }
    expect([...rows].sort((p, q) => p.position - q.position).map((r) => r.id)).toEqual(["now", "a", "b", "c", "x", "y"]);
  });
  it("returns null for an unknown row so the index fallback applies", async () => {
    const { positionBeforeItem } = await import("./liveInsertTarget");
    expect(positionBeforeItem([{ id: "x", position: 10 }], "missing")).toBeNull();
  });
  it("goes 10 before the first row", async () => {
    const { positionBeforeItem } = await import("./liveInsertTarget");
    expect(positionBeforeItem([{ id: "x", position: 0 }], "x")).toBe(-10);
  });
});
