import { describe, expect, it } from "vitest";
import {
  moveKeyTo,
  orderForMode,
  reorderAreaPrefs,
  toggleHiddenPref,
  visibleForMode,
  wishSlotKey,
  wishTagSlotKey,
} from "./talkProEdit";
import { isTalkSlotKey } from "./talkSymbols";

describe("talkProEdit", () => {
  it("hiding keeps the stored position", () => {
    const next = toggleHiddenPref({ a: { isHidden: false, sortIndex: 3 } }, "a", true);
    expect(next.a).toEqual({ isHidden: true, sortIndex: 3 });
  });

  it("reorder inside one area never moves another area's tile", () => {
    const prefs = { x: { isHidden: false, sortIndex: 7 } };
    const next = reorderAreaPrefs(prefs, ["c", "a", "b"]);
    expect(next.x.sortIndex).toBe(7);
    expect([next.c.sortIndex, next.a.sortIndex, next.b.sortIndex]).toEqual([0, 1, 2]);
  });

  it("the eight main areas cannot be reordered", () => {
    const prefs = {};
    expect(reorderAreaPrefs(prefs, ["area.food", "area.body"])).toBe(prefs);
  });

  it("drag moves a tile to any place and the rest shift", () => {
    expect(moveKeyTo(["a", "b", "c", "d"], "d", "a")).toEqual(["d", "a", "b", "c"]);
  });

  it("hidden tiles show only while Pro is on", () => {
    const prefs = { b: { isHidden: true, sortIndex: null } };
    expect(visibleForMode(["a", "b"], prefs, (k) => k, false)).toEqual(["a"]);
    expect(visibleForMode(["a", "b"], prefs, (k) => k, true)).toEqual(["a", "b"]);
  });

  it("wish activities and categories get valid, distinct place keys", () => {
    const id = "3f1c2a9e-1b2c-4d5e-8f90-123456789abc";
    expect(wishSlotKey(id)).toBe(`talk.wish.${id}`);
    expect(wishTagSlotKey("Draußen & Natur")).toBe("talk.wish.tag.draussen-natur");
    expect(isTalkSlotKey(wishSlotKey(id))).toBe(true);
    expect(isTalkSlotKey(wishTagSlotKey("Draußen & Natur"))).toBe(true);
  });

  it("stored order wins; hidden wish tiles drop out only outside Pro", () => {
    const prefs = { c: { isHidden: false, sortIndex: 0 }, a: { isHidden: true, sortIndex: 1 } };
    expect(orderForMode(["a", "b", "c"], prefs, (k) => k, true)).toEqual(["c", "a", "b"]);
    expect(orderForMode(["a", "b", "c"], prefs, (k) => k, false)).toEqual(["c", "b"]);
  });
});
