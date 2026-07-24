import { describe, expect, it } from "vitest";
import {
  WHEEL_ITEM_H,
  loopRecenterDelta,
  loopSelectedValue,
  wheelRange,
} from "./wheel";

describe("wheel pure helpers", () => {
  it("WHEEL_ITEM_H matches h-11 row height", () => {
    expect(WHEEL_ITEM_H).toBe(44);
  });

  it("wheelRange builds inclusive stepped ranges", () => {
    expect(wheelRange(0, 10, 2)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(wheelRange(0, 990, 10)).toHaveLength(100);
  });

  it("loopSelectedValue wraps in both directions", () => {
    const opts = [0, 10, 20, 30];
    expect(loopSelectedValue(0, opts)).toBe(0);
    expect(loopSelectedValue(4, opts)).toBe(0);
    expect(loopSelectedValue(-1, opts)).toBe(30);
    expect(loopSelectedValue(9, opts)).toBe(10);
    expect(loopSelectedValue(0, [])).toBeUndefined();
  });

  it("loopRecenterDelta stays in middle block", () => {
    const len = 100;
    expect(loopRecenterDelta(50, len)).toBe(len); // first block → jump down
    expect(loopRecenterDelta(150, len)).toBe(0); // middle → stay
    expect(loopRecenterDelta(250, len)).toBe(-len); // last block → jump up
    expect(loopRecenterDelta(10, 0)).toBe(0);
  });
});
