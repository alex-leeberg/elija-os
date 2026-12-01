import { describe, expect, it } from "vitest";
import { isAdultItemLocked } from "./adultMode";

describe("isAdultItemLocked", () => {
  const closed = new Set(["R"]);
  it("locks done and vetoed cards", () => {
    expect(isAdultItemLocked({ completedAt: "x" }, closed)).toBe(true);
    expect(isAdultItemLocked({ childVetoedAt: "x" }, closed)).toBe(true);
  });
  it("locks steps of a closed routine", () => {
    expect(isAdultItemLocked({ parentItemId: "R" }, closed)).toBe(true);
  });
  it("keeps open cards and open-routine steps movable", () => {
    expect(isAdultItemLocked({}, closed)).toBe(false);
    expect(isAdultItemLocked({ parentItemId: "O" }, closed)).toBe(false);
  });
});
