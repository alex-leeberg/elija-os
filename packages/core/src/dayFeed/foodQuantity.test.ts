import { describe, expect, it } from "vitest";

import {
  convertFoodQuantity,
  FOOD_UNITS,
  foodQuantityStep,
  formatFraction,
  guessDrink,
  isDrinkCategory,
  packToGrams,
  legacyAmountToUnit,
  normalizeFoodQuantityUnit,
} from "./foodQuantity";

describe("food quantity", () => {
  it("offers piece, pack and grams for food — no kilograms", () => {
    expect(FOOD_UNITS).toEqual(["piece", "pack", "g"]);
  });

  it("normalizes stored family units", () => {
    expect(normalizeFoodQuantityUnit("Stück")).toBe("piece");
    expect(normalizeFoodQuantityUnit("Packung")).toBe("pack");
    expect(normalizeFoodQuantityUnit("Gramm")).toBe("g");
    expect(normalizeFoodQuantityUnit("kg")).toBe("g");
    expect(normalizeFoodQuantityUnit("Glas")).toBe("glass");
    expect(normalizeFoodQuantityUnit(null, true)).toBe("glass");
  });

  it("shows old kilogram entries as grams", () => {
    expect(legacyAmountToUnit(1.25, "kg")).toBe(1250);
    expect(legacyAmountToUnit(2, "Stück")).toBe(2);
  });

  it("converts glasses and millilitres with 200 ml per glass", () => {
    expect(convertFoodQuantity(1.5, "glass", "ml")).toBe(300);
    expect(convertFoodQuantity(100, "ml", "glass")).toBe(0.5);
    expect(convertFoodQuantity(2, "piece", "g")).toBeNull();
  });

  it("packs and glasses move in quarters", () => {
    expect(foodQuantityStep("pack")).toBe(0.25);
    expect(formatFraction(0.5)).toBe("½");
    expect(formatFraction(1.5)).toBe("1½");
    expect(formatFraction(0.25)).toBe("¼");
  });

  it("recognises drinks by category", () => {
    expect(isDrinkCategory("Getränk")).toBe(true);
    expect(isDrinkCategory("Gebäck")).toBe(false);
  });

  it("guesses drinks from the name for new foods", () => {
    expect(guessDrink("Apfelsaft")).toBe(true);
    expect(guessDrink("Pizza")).toBe(false);
  });

  it("converts packs to grams when the pack size is known", () => {
    expect(packToGrams(0.5, 150)).toBe(75);
    expect(packToGrams(1, null)).toBeNull();
  });
});
