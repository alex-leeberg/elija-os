import { describe, expect, it } from "vitest";

import { MODULE_MONTHLY_FISH } from "./fishRates";
import { monthlyBurnFish } from "./burnRate";

describe("monthlyBurnFish", () => {
  it("is zero without premium modules", () => {
    expect(monthlyBurnFish([])).toBe(0);
    expect(monthlyBurnFish([{ enabled: true, isLlm: false }])).toBe(0);
  });

  it("ignores disabled premium modules", () => {
    expect(monthlyBurnFish([{ enabled: false, isLlm: true }])).toBe(0);
  });

  it("sums the fixed monthly price of every active premium module", () => {
    expect(
      monthlyBurnFish([
        { enabled: true, isLlm: true },
        { enabled: true, isLlm: true },
        { enabled: true, isLlm: false },
        { enabled: false, isLlm: true },
      ]),
    ).toBe(2 * MODULE_MONTHLY_FISH);
  });

  it("never bills roadmap rows", () => {
    expect(
      monthlyBurnFish([{ enabled: true, isLlm: true, category: "roadmap" }]),
    ).toBe(0);
  });
});
