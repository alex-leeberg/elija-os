import { describe, expect, it } from "vitest";

import { shouldSnap } from "./snapGate";

describe("shouldSnap", () => {
  it("allows snap in inspect mode", () => {
    expect(shouldSnap({ mode: "inspect" })).toBe(true);
  });

  it("blocks snap in pan mode", () => {
    expect(shouldSnap({ mode: "pan" })).toBe(false);
  });
});
