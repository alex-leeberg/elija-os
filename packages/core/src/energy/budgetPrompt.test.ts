import { describe, expect, it } from "vitest";

import { ENERGY_FLOOR, buildEnergyBudgetBlock } from "./budgetPrompt";

describe("buildEnergyBudgetBlock", () => {
  it("stays empty without a charge", () => {
    expect(buildEnergyBudgetBlock({ currentCharge: null })).toBe("");
    expect(buildEnergyBudgetBlock({ currentCharge: undefined })).toBe("");
  });

  it("renders the charge, the scale and the floor rule", () => {
    const block = buildEnergyBudgetBlock({ currentCharge: 62.4, endCharge: 20 });
    expect(block).toContain("CURRENT CHARGE: 62");
    expect(block).toContain("PROJECTED AT END OF DAY (current plan): 20");
    expect(block).toContain("−− = -18");
    expect(block).not.toContain("−−−");
    expect(block).toContain(`stay above ${ENERGY_FLOOR}`);
  });

  it("lists planned item costs with glyph and sign", () => {
    const block = buildEnergyBudgetBlock({
      currentCharge: 80,
      existing: [
        { label: "Schule", startTime: "08:00", delta: -18 },
        { label: "Zug spielen", startTime: "15:00", delta: 18 },
        { label: "broken", delta: Number.NaN },
      ],
    });
    expect(block).toContain("08:00 Schule → −− -18");
    expect(block).toContain("15:00 Zug spielen → ++ +18");
    expect(block).not.toContain("broken");
  });

  it("names an existing tipping point", () => {
    const block = buildEnergyBudgetBlock({ currentCharge: 30, tippingPointLabel: "Therapie" });
    expect(block).toContain('ALREADY CRITICAL AT: "Therapie"');
  });
});

import { describe as d2, expect as e2, it as i2 } from "vitest";
import { buildEnergyBudgetBlock as build2 } from "./budgetPrompt";
d2("tide block", () => {
  i2("names the family's own regulating activities and tomorrow's bill", () => {
    const block = build2({ currentCharge: 60, morningPenaltyTomorrow: 12, overheatLabel: "Torte", regulatingLabels: ["Trampolin"] });
    e2(block).toContain('"Trampolin"');
    e2(block).toContain("-12");
    e2(block).toContain('"Torte"');
  });
  i2("stays silent without tide signals", () => {
    e2(build2({ currentCharge: 60 })).not.toContain("TIDE MODEL");
  });
});
