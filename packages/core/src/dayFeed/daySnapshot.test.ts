import { describe, expect, it } from "vitest";

import { completeDaySnapshot } from "./daySnapshot";

const firstEnergy = { startCharge: 75, endCharge: 42, tippingPointId: "lunch", source: "ledger" };
const laterEnergy = { startCharge: 60, endCharge: 20, tippingPointId: "school", source: "ledger" };

describe("completeDaySnapshot", () => {
  it("captures missing values", () => {
    expect(
      completeDaySnapshot(
        { energySnapshot: null, dominantSymbolSetId: null },
        { energySnapshot: firstEnergy, dominantSymbolSetId: "theme-a" },
      ),
    ).toEqual({ energySnapshot: firstEnergy, dominantSymbolSetId: "theme-a" });
  });

  it("does not rewrite an already closed day", () => {
    expect(
      completeDaySnapshot(
        { energySnapshot: firstEnergy, dominantSymbolSetId: "theme-a" },
        { energySnapshot: laterEnergy, dominantSymbolSetId: "theme-b" },
      ),
    ).toEqual({ energySnapshot: firstEnergy, dominantSymbolSetId: "theme-a" });
  });
});