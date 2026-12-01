import { describe, expect, it } from "vitest";

import { resolveKidCardMotionState } from "./cardMotion";

describe("resolveKidCardMotionState", () => {
  it("rests until the card is touched", () => {
    expect(resolveKidCardMotionState({ pressed: false, dragging: false, inserting: false })).toBe(
      "idle",
    );
    expect(resolveKidCardMotionState({ pressed: true, dragging: false, inserting: false })).toBe(
      "pressed",
    );
  });

  it("drops the press scale as soon as dragging starts", () => {
    expect(resolveKidCardMotionState({ pressed: true, dragging: true, inserting: false })).toBe(
      "dragging",
    );
  });

  it("always gives insertion the highest visual priority", () => {
    expect(resolveKidCardMotionState({ pressed: true, dragging: true, inserting: true })).toBe(
      "inserting",
    );
  });
});