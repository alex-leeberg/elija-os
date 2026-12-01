import { describe, expect, it } from "vitest";

import {
  ENERGY_TONE_SURFACE,
  surfaceClassForDelta,
  toneFromDelta,
  toneFromStep,
} from "./energyColor";

describe("energyColor", () => {
  it("maps charging steps to green", () => {
    expect(toneFromDelta(18)).toBe("charge");
    expect(toneFromDelta(9)).toBe("charge");
    expect(toneFromStep("charge2")).toBe("charge");
  });

  it("maps draining steps to red", () => {
    expect(toneFromDelta(-3)).toBe("drain");
    expect(toneFromDelta(-9)).toBe("drain");
    expect(toneFromDelta(-18)).toBe("drain");
    expect(toneFromDelta(-30)).toBe("drain");
  });

  it("maps small positive Tide values to green instead of neutral", () => {
    expect(toneFromDelta(3)).toBe("charge");
  });

  it("treats zero and missing values as neutral white", () => {
    expect(toneFromDelta(0)).toBe("neutral");
    expect(toneFromDelta(null)).toBe("neutral");
    expect(toneFromDelta(undefined)).toBe("neutral");
    expect(toneFromDelta(Number.NaN)).toBe("neutral");
    expect(surfaceClassForDelta(null)).toBe(ENERGY_TONE_SURFACE.neutral);
  });

  it("never returns an empty class for a known tone", () => {
    for (const tone of ["charge", "neutral", "drain"] as const) {
      expect(ENERGY_TONE_SURFACE[tone].length).toBeGreaterThan(0);
    }
  });
});
