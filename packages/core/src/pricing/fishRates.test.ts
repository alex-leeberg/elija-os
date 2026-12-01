import { describe, expect, it } from "vitest";

import {
  budgetCentsToFish,
  CENTS_PER_FISH,
  centsToFish,
  EUR_PER_FISH,
  fishToCents,
  fixedFishFor,
  formatFish,
  eurosToFish,
  isFreeAction,
  MODULE_MONTHLY_FISH,
} from "./fishRates";

describe("fishRates", () => {
  it("uses the 10-cent rule", () => {
    expect(CENTS_PER_FISH).toBe(10);
    expect(EUR_PER_FISH).toBeCloseTo(0.1, 10);
  });

  it("grants 100 fish for a 10 EUR package", () => {
    expect(eurosToFish(10)).toBe(100);
    expect(eurosToFish(20)).toBe(200);
    expect(centsToFish(1000)).toBe(100);
  });

  it("round-trips fish and cents", () => {
    expect(fishToCents(100)).toBe(1000);
    expect(fishToCents(-5)).toBe(0);
    expect(centsToFish(0)).toBe(0);
    // never give away a partial fish
    expect(centsToFish(1)).toBe(1);
    expect(centsToFish(11)).toBe(2);
  });

  it("prices chat free and heavy generation at 1 fish", () => {
    expect(fixedFishFor("bear_chat")).toBe(0);
    expect(isFreeAction("bear_chat")).toBe(true);
    expect(fixedFishFor("symbol_generation")).toBe(1);
    expect(fixedFishFor("ocr_extract")).toBe(1);
    expect(isFreeAction("symbol_generation")).toBe(false);
  });

  it("falls back to the module run price for unknown slugs", () => {
    expect(fixedFishFor("unknown-module")).toBe(1);
    expect(fixedFishFor("unknown-module", 7)).toBe(7);
  });

  it("keeps the module monthly price at 20 fish (200 stored cents)", () => {
    expect(MODULE_MONTHLY_FISH).toBe(20);
    expect(budgetCentsToFish(200)).toBe(MODULE_MONTHLY_FISH);
  });

  it("formats fish without any currency symbol", () => {
    expect(formatFish(1000)).toBe("1.000 🐟");
    expect(formatFish(1000, "en-GB")).toBe("1,000 🐟");
    expect(formatFish(0)).not.toContain("€");
  });
});
