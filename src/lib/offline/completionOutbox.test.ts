import { describe, expect, it } from "vitest";
import { addToOutbox, idsForDay, isNetworkFailure, parseOutbox, removeFromOutbox } from "./completionOutbox";

const e = (itemId: string, dayKey = "2026-11-21") => ({ itemId, dayKey, key: `k-${itemId}`, at: 1 });

describe("completionOutbox", () => {
  it("keeps each card id once", () => {
    expect(addToOutbox([e("a")], e("a"))).toHaveLength(1);
  });
  it("drops entries of another day", () => {
    expect(addToOutbox([e("a", "2026-11-20")], e("b"))).toEqual([e("b")]);
  });
  it("removes a confirmed id", () => {
    expect(removeFromOutbox([e("a"), e("b")], "a")).toEqual([e("b")]);
  });
  it("lists only today's ids", () => {
    expect(idsForDay([e("a"), e("b", "2026-11-20")], "2026-11-21")).toEqual(["a"]);
  });
  it("ignores broken storage", () => {
    expect(parseOutbox("{nope")).toEqual([]);
  });
  it("treats offline and fetch errors as network failures, server refusals not", () => {
    expect(isNetworkFailure(new Error("x"), false)).toBe(true);
    expect(isNetworkFailure(new TypeError("Failed to fetch"), true)).toBe(true);
    expect(isNetworkFailure(new Error("locked"), true)).toBe(false);
  });
});
