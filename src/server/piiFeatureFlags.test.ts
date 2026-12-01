import { describe, expect, it } from "vitest";

import { decideFeature } from "./featureFlags.server";
import { maskPhone } from "./pii.server";

describe("decideFeature", () => {
  it("is off by default", () => {
    expect(decideFeature({}, "pii_encryption")).toBe(false);
    expect(decideFeature(null, "pii_encryption")).toBe(false);
    expect(decideFeature(undefined, "pii_encryption")).toBe(false);
  });

  it("only a literal true enables a feature", () => {
    expect(decideFeature({ x: true }, "x")).toBe(true);
    expect(decideFeature({ x: "true" }, "x")).toBe(false);
    expect(decideFeature({ x: 1 }, "x")).toBe(false);
    expect(decideFeature({ x: false }, "x")).toBe(false);
  });
});

describe("maskPhone", () => {
  it("keeps only the last two digits", () => {
    expect(maskPhone("+4915112345678")).toBe("••••••••••••78");
  });

  it("handles empty and short values", () => {
    expect(maskPhone("")).toBe("");
    expect(maskPhone(null)).toBe("");
    expect(maskPhone("49")).toBe("••");
  });
});
