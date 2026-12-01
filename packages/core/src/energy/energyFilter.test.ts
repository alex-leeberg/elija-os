import { describe, expect, it } from "vitest";

import { energyBucket, matchesEnergyFilter } from "./energyFilter";

describe("energyBucket", () => {
  it("prefers the fine-grained ledger delta", () => {
    expect(energyBucket({ energyImpact: "charge", energyDelta: -2 })).toBe("drain");
    expect(energyBucket({ energyImpact: "drain", energyDelta: 3 })).toBe("charge");
  });

  it("falls back to the coarse flag", () => {
    expect(energyBucket({ energyImpact: "charge", energyDelta: null })).toBe("charge");
  });

  it("treats an explicit zero delta as neutral", () => {
    expect(energyBucket({ energyDelta: 0 })).toBe("neutral");
  });

  it("returns null when the row carries no energy signal", () => {
    expect(energyBucket({})).toBeNull();
    expect(energyBucket({ energyImpact: null, energyDelta: null })).toBeNull();
  });
});

describe("matchesEnergyFilter", () => {
  it("passes everything on 'all'", () => {
    expect(matchesEnergyFilter({}, "all")).toBe(true);
  });

  it("filters by bucket", () => {
    expect(matchesEnergyFilter({ energyDelta: -1 }, "drain")).toBe(true);
    expect(matchesEnergyFilter({ energyDelta: -1 }, "charge")).toBe(false);
    expect(matchesEnergyFilter({ energyImpact: "neutral" }, "neutral")).toBe(true);
  });

  it("excludes unrated rows from every concrete bucket", () => {
    for (const key of ["charge", "drain", "neutral"] as const) {
      expect(matchesEnergyFilter({}, key)).toBe(false);
    }
  });
});
