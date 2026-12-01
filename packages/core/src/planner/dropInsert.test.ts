import { describe, expect, it } from "vitest";

import {
  dropTargetForEdge,
  edgeFromRects,
  resolveDropRowId,
  topLevelRowIds,
} from "./dropInsert";

const rows = ["a", "b", "c"];

describe("dropTargetForEdge", () => {
  it("drops above the very first row", () => {
    expect(dropTargetForEdge(rows, "a", "before")).toEqual({ insertAt: 0, afterItemId: undefined });
  });

  it("drops into the gap between two rows", () => {
    expect(dropTargetForEdge(rows, "a", "after")).toEqual({ insertAt: 1, afterItemId: "a" });
    expect(dropTargetForEdge(rows, "b", "before")).toEqual({ insertAt: 1, afterItemId: "a" });
  });

  it("drops at the end of the day", () => {
    expect(dropTargetForEdge(rows, "c", "after")).toEqual({ insertAt: 3, afterItemId: "c" });
  });

  it("falls back to the end when the target is unknown or missing", () => {
    expect(dropTargetForEdge(rows, null, "before")).toEqual({ insertAt: 3, afterItemId: "c" });
    expect(dropTargetForEdge(rows, "zzz", "after")).toEqual({ insertAt: 3, afterItemId: "c" });
  });

  it("handles an empty day", () => {
    expect(dropTargetForEdge([], null, "before")).toEqual({ insertAt: 0, afterItemId: undefined });
  });
});

describe("edgeFromRects", () => {
  it("reads the upper half as before and the lower half as after", () => {
    expect(edgeFromRects(10, { top: 0, height: 64 })).toBe("before");
    expect(edgeFromRects(50, { top: 0, height: 64 })).toBe("after");
  });
});

describe("visible rows only", () => {
  const rows = [
    { id: "a" },
    { id: "routine", parentItemId: null },
    { id: "child-1", parentItemId: "routine" },
    { id: "child-2", parentItemId: "routine" },
    { id: "b" },
  ];

  it("ignores routine children as visible rows", () => {
    expect(topLevelRowIds(rows)).toEqual(["a", "routine", "b"]);
  });

  it("resolves a hovered routine child to its routine block", () => {
    expect(resolveDropRowId(rows, "child-2")).toBe("routine");
    expect(resolveDropRowId(rows, "b")).toBe("b");
  });

  const visible = topLevelRowIds(rows);

  it("drops at the very top", () => {
    expect(dropTargetForEdge(visible, "a", "before")).toEqual({
      insertAt: 0,
      afterItemId: undefined,
    });
  });

  it("drops between two activities", () => {
    expect(dropTargetForEdge(visible, "a", "after")).toEqual({ insertAt: 1, afterItemId: "a" });
  });

  it("drops before and after a whole routine block", () => {
    expect(dropTargetForEdge(visible, resolveDropRowId(rows, "child-1"), "before")).toEqual({
      insertAt: 1,
      afterItemId: "a",
    });
    expect(dropTargetForEdge(visible, resolveDropRowId(rows, "child-2"), "after")).toEqual({
      insertAt: 2,
      afterItemId: "routine",
    });
  });

  it("drops at the end and on an empty day", () => {
    expect(dropTargetForEdge(visible, "b", "after")).toEqual({ insertAt: 3, afterItemId: "b" });
    expect(dropTargetForEdge([], null, "after")).toEqual({ insertAt: 0, afterItemId: undefined });
  });
});
