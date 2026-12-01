import { describe, expect, it } from "vitest";

import { topLevelCount } from "./appendPosition";

describe("topLevelCount", () => {
  it("is zero for an empty day", () => {
    expect(topLevelCount([])).toBe(0);
  });

  it("counts plain rows", () => {
    expect(topLevelCount([{}, { parentItemId: null }, {}])).toBe(3);
  });

  it("ignores routine children", () => {
    expect(
      topLevelCount([
        {}, // activity
        {}, // routine parent
        { parentItemId: "r" },
        { parentItemId: "r" },
        { parentItemId: "r" },
      ]),
    ).toBe(2);
  });
});
