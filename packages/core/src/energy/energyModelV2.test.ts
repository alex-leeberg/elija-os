import { describe, expect, it } from "vitest";

import {
  AFTERGLOW_TENDENCY_ORDER,
  ENERGY_MODEL_V2,
  ENERGY_STEP_V2_DELTA,
  ENERGY_STEP_V2_GLYPH,
  ENERGY_STEP_V2_ORDER,
  afterglowAddedV2,
  energyBookingV2,
} from "./energyModelV2";

describe("Energy model v2", () => {
  it("has one balanced five-step battery scale", () => {
    expect(ENERGY_STEP_V2_ORDER).toEqual(["charge2", "charge1", "neutral", "drain1", "drain2"]);
    expect(ENERGY_STEP_V2_ORDER.map((step) => ENERGY_STEP_V2_GLYPH[step])).toEqual(["++", "+", "•", "−", "−−"]);
    expect(ENERGY_STEP_V2_ORDER.map((step) => ENERGY_STEP_V2_DELTA[step])).toEqual([18, 9, 0, -9, -18]);
  });

  it("keeps strong and gentle charging distinct while capping regulation", () => {
    expect(energyBookingV2({ step: "charge2", durationMinutes: 30 })).toBe(15);
    expect(energyBookingV2({ step: "charge1", durationMinutes: 30 })).toBe(9);
    expect(energyBookingV2({ step: "charge2", durationMinutes: 60 })).toBe(30);
  });

  it("uses duration and visible novelty without a third deficit label", () => {
    expect(energyBookingV2({ step: "drain1", durationMinutes: 30, occurrences30d: 5 })).toBe(-9);
    expect(energyBookingV2({ step: "drain1", durationMinutes: 30, occurrences30d: 0 })).toBe(-18);
    expect(energyBookingV2({ step: "drain2", durationMinutes: 180 })).toBe(-40);
  });

  it("keeps today and tomorrow independent", () => {
    expect(AFTERGLOW_TENDENCY_ORDER).toEqual(["none", "may", "often"]);
    expect(afterglowAddedV2({ bookedDelta: 8, tendency: "often", familyFactor: 0.3 })).toBe(2);
    expect(afterglowAddedV2({ bookedDelta: -18, tendency: "may", familyFactor: 0.3 })).toBe(3);
    expect(afterglowAddedV2({ bookedDelta: -18, tendency: "none", familyFactor: 0.3 })).toBe(0);
  });

  it("shares the user-facing critical floor", () => {
    expect(ENERGY_MODEL_V2.criticalFloor).toBe(34);
  });
});