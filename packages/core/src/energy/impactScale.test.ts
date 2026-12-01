import { describe, expect, it } from "vitest";

import {
  deriveEnergyStep,
  displayStepFromDelta,
  effectiveEnergyDelta,
  signedEnergyLabel,
  stepFromDelta,
  ENERGY_STEP_DELTA,
} from "./impactScale";

describe("deriveEnergyStep", () => {
  it("maps charge activities to charging steps", () => {
    expect(deriveEnergyStep("charge", 1)).toBe("charge2");
    expect(deriveEnergyStep("charge", 3)).toBe("charge1");
  });

  it("scales drain by cognitive load", () => {
    expect(deriveEnergyStep("drain", 1)).toBe("drain1");
    expect(deriveEnergyStep("drain", 2)).toBe("drain2");
    expect(deriveEnergyStep("drain", 3)).toBe("drain3");
  });

  it("treats null load as medium", () => {
    expect(deriveEnergyStep("drain", null)).toBe("drain2");
    expect(deriveEnergyStep(null, null)).toBe("drain1");
  });

  it("still costs energy for hard neutral activities", () => {
    expect(deriveEnergyStep("neutral", 3)).toBe("drain2");
    expect(deriveEnergyStep("neutral", 1)).toBe("neutral");
  });
});

describe("effectiveEnergyDelta", () => {
  it("prefers an explicit override", () => {
    expect(effectiveEnergyDelta({ energyDelta: -18, energyImpact: "charge" })).toBe(-18);
  });

  it("clamps absurd overrides", () => {
    expect(effectiveEnergyDelta({ energyDelta: -900 })).toBe(-40);
    expect(effectiveEnergyDelta({ energyDelta: 900 })).toBe(40);
  });

  it("falls back to the derivation", () => {
    expect(effectiveEnergyDelta({ energyImpact: "charge", cognitiveLoad: 1 })).toBe(
      ENERGY_STEP_DELTA.charge2,
    );
  });
});

describe("stepFromDelta", () => {
  it("snaps to the nearest ladder step", () => {
    expect(stepFromDelta(-29)).toBe("drain3");
    expect(stepFromDelta(1)).toBe("neutral");
    expect(stepFromDelta(10)).toBe("charge1");
  });
});

describe("Tide-safe energy display", () => {
  it("keeps every non-zero Tide value visibly signed", () => {
    expect(displayStepFromDelta(-3)).toBe("drain1");
    expect(displayStepFromDelta(3)).toBe("charge1");
    expect(displayStepFromDelta(0)).toBe("neutral");
  });

  it("formats exact routine sums without inventing a demand level", () => {
    expect(signedEnergyLabel(-39)).toBe("−39");
    expect(signedEnergyLabel(12)).toBe("+12");
    expect(signedEnergyLabel(0)).toBe("0");
  });
});
