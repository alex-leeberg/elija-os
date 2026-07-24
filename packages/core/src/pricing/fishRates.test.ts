import { describe, expect, it } from "vitest";

import {
  centsToFish,
  EUR_PER_FISH,
  estimatedFishFor,
  eurosToFish,
  MODULE_FISH_ESTIMATES,
} from "./fishRates";

describe("fishRates", () => {
  it("uses a 1:1 cent→fish rate", () => {
    expect(EUR_PER_FISH).toBe(0.01);
    expect(centsToFish(42)).toBe(42);
    expect(centsToFish(-5)).toBe(0);
  });

  it("converts euros to fish", () => {
    expect(eurosToFish(1)).toBe(100);
    expect(eurosToFish(2.5)).toBe(250);
  });

  it("exposes fallback estimates", () => {
    expect(estimatedFishFor("memory_consolidation")).toBe(
      MODULE_FISH_ESTIMATES.memory_consolidation,
    );
    expect(estimatedFishFor("unknown-module")).toBe(20);
    expect(estimatedFishFor("unknown-module", 7)).toBe(7);
  });
});
