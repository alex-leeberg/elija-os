import { describe, expect, it } from "vitest";

import { brainPlusPlacement } from "./brainPlusPlacement";

describe("brainPlusPlacement", () => {
  it("leaves one solo action for an unanswered activity question", () => {
    expect(brainPlusPlacement({ hasQuestion: true, logCount: 0, canAdd: true })).toBe("solo");
  });

  it("moves the same action into the rail after the first log", () => {
    expect(brainPlusPlacement({ hasQuestion: true, logCount: 1, canAdd: true })).toBe("rail");
  });

  it("never exposes an action on a read-only row", () => {
    expect(brainPlusPlacement({ hasQuestion: true, logCount: 3, canAdd: false })).toBe("none");
  });
});