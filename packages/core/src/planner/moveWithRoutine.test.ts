import { describe, expect, it } from "vitest";
import { moveWithRoutine, type MoveRow, type MoveResult } from "./moveWithRoutine";

// Day: a | Morgen[z, k] | f | Abend[t, p]
const day = (closeAbend = false): MoveRow[] => [
  { id: "a", parentId: null },
  { id: "M", parentId: null, isRoutine: true },
  { id: "f", parentId: null },
  { id: "A", parentId: null, isRoutine: true, closed: closeAbend },
  { id: "z", parentId: "M" },
  { id: "k", parentId: "M" },
  { id: "t", parentId: "A" },
  { id: "p", parentId: "A" },
];
const ok = (r: ReturnType<typeof moveWithRoutine>) => r as MoveResult;

describe("moveWithRoutine", () => {
  it("drags a step out of its routine: it becomes plain and the routine shrinks", () => {
    const r = ok(moveWithRoutine(day(), "z", "a"));
    expect(r.newParentId).toBeNull();
    expect(r.topLevel).toEqual(["z", "a", "M", "f", "A"]);
    expect(r.childrenByParent.M).toEqual(["k"]);
  });

  it("reorders inside the same routine and keeps it a step", () => {
    const r = ok(moveWithRoutine(day(), "z", null, "k"));
    expect(r.newParentId).toBe("M");
    expect(r.childrenByParent.M).toEqual(["k", "z"]);
  });

  it("joins a routine only between two of its steps", () => {
    const r = ok(moveWithRoutine(day(), "a", "k"));
    expect(r.newParentId).toBe("M");
    expect(r.childrenByParent.M).toEqual(["z", "a", "k"]);
    expect(r.topLevel).toEqual(["M", "f", "A"]);
  });

  it("removes the empty routine shell when its last step leaves", () => {
    const rows = day().filter((r) => r.id !== "k");
    const r = ok(moveWithRoutine(rows, "z", null, "f"));
    expect(r.emptiedParentId).toBe("M");
    expect(r.topLevel).toEqual(["a", "f", "z", "A"]);
  });

  it("locks completed or vetoed routines both ways", () => {
    expect(moveWithRoutine(day(true), "t", "a")).toBe("locked-routine");
    expect(moveWithRoutine(day(true), "f", "p")).toBe("locked-routine");
  });

  it("never moves a closed item", () => {
    const rows = day().map((r) => (r.id === "a" ? { ...r, closed: true } : r));
    expect(moveWithRoutine(rows, "a", null)).toBe("closed");
  });

  it("moves the Now step (first leaf) behind a later item", () => {
    const r = ok(moveWithRoutine(day(), "z", null, "f"));
    expect(r.topLevel).toEqual(["a", "M", "f", "z", "A"]);
  });

  it("reports a no-op", () => {
    expect(moveWithRoutine(day(), "a", "z")).toBe("noop");
  });

  it("never lands before a done or vetoed item (past stays put)", () => {
    const rows = day().map((r) => (r.id === "a" ? { ...r, closed: true } : r));
    expect(moveWithRoutine(rows, "f", "a")).toBe("locked-past");
    expect(ok(moveWithRoutine(rows, "f", "M")).topLevel).toEqual(["a", "f", "M", "A"]);
  });
});
