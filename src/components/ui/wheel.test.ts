import { describe, expect, it } from "vitest";

import { loopRecenterDelta, loopSelectedValue } from "./wheel";

describe("loopSelectedValue", () => {
  const opts = [0, 10, 20, 30, 40]; // len=5

  it("maps middle-block indices straight to the option", () => {
    expect(loopSelectedValue(5, opts)).toBe(0); // middle-copy index 0
    expect(loopSelectedValue(7, opts)).toBe(20);
    expect(loopSelectedValue(9, opts)).toBe(40);
  });

  it("wraps first-block indices to the canonical value", () => {
    expect(loopSelectedValue(0, opts)).toBe(0);
    expect(loopSelectedValue(4, opts)).toBe(40);
  });

  it("wraps last-block indices to the canonical value", () => {
    expect(loopSelectedValue(10, opts)).toBe(0);
    expect(loopSelectedValue(14, opts)).toBe(40);
  });

  it("handles negative indices (defensive)", () => {
    expect(loopSelectedValue(-1, opts)).toBe(40);
    expect(loopSelectedValue(-5, opts)).toBe(0);
  });

  it("returns undefined for empty options", () => {
    expect(loopSelectedValue(3, [] as number[])).toBeUndefined();
  });
});

describe("loopRecenterDelta", () => {
  const len = 100; // matches the real fraction wheel (0..990 step 10)

  it("returns 0 when the user is already in the middle block", () => {
    expect(loopRecenterDelta(100, len)).toBe(0);
    expect(loopRecenterDelta(150, len)).toBe(0);
    expect(loopRecenterDelta(199, len)).toBe(0);
  });

  it("jumps +len when the user landed in the first block", () => {
    expect(loopRecenterDelta(0, len)).toBe(100);
    expect(loopRecenterDelta(99, len)).toBe(100);
  });

  it("jumps -len when the user landed in the last block", () => {
    expect(loopRecenterDelta(200, len)).toBe(-100);
    expect(loopRecenterDelta(299, len)).toBe(-100);
  });

  it("never recenters when length is zero", () => {
    expect(loopRecenterDelta(5, 0)).toBe(0);
  });
});
