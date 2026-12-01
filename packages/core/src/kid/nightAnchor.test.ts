import { describe, expect, it } from "vitest";
import { pickNightAnchor } from "./nightAnchor";

describe("pickNightAnchor", () => {
  it("prefers the open bedtime card over one ticked off early", () => {
    expect(pickNightAnchor([
      { id: "a", isBedtime: true, closed: true },
      { id: "x", isBedtime: false, closed: false },
      { id: "b", isBedtime: true, closed: false },
    ])).toBe("b");
  });
  it("uses the last bedtime card when all are done", () => {
    expect(pickNightAnchor([
      { id: "a", isBedtime: true, closed: true },
      { id: "b", isBedtime: true, closed: true },
    ])).toBe("b");
  });
  it("returns null without a bedtime card", () => {
    expect(pickNightAnchor([{ id: "x", isBedtime: false, closed: false }])).toBeNull();
  });
});
