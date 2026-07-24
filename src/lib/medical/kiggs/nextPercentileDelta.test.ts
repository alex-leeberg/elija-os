import { describe, expect, it } from "vitest";

import { nextOfficialPercentileDelta } from "./nextPercentileDelta";

const refs = {
  P3: 10,
  P5: 11,
  P10: 12,
  P25: 13,
  P50: 15,
  P75: 17,
  P90: 19,
  P95: 20,
  P97: 21,
} as const;

describe("nextOfficialPercentileDelta", () => {
  it("targets P3 when the child is below P3", () => {
    const r = nextOfficialPercentileDelta(9.6, refs);
    expect(r).not.toBeNull();
    expect(r!.target).toBe("P3");
    expect(r!.delta).toBeCloseTo(0.4, 5);
    expect(r!.targetPct).toBe(3);
    expect(r!.childrenAbovePct).toBe(97);
  });

  it("targets P25 when the child sits between P10 and P25", () => {
    const r = nextOfficialPercentileDelta(12.5, refs);
    expect(r!.target).toBe("P25");
    expect(r!.delta).toBeCloseTo(0.5, 5);
    expect(r!.childrenAbovePct).toBe(75);
  });

  it("targets P75 when sitting exactly on P50 (strictly greater)", () => {
    const r = nextOfficialPercentileDelta(15, refs);
    expect(r!.target).toBe("P75");
    expect(r!.delta).toBeCloseTo(2, 5);
  });

  it("returns null when above P97", () => {
    expect(nextOfficialPercentileDelta(22, refs)).toBeNull();
  });

  it("returns null for non-finite values", () => {
    expect(nextOfficialPercentileDelta(Number.NaN, refs)).toBeNull();
  });

  it("skips missing reference percentiles", () => {
    const partial = { P50: 15, P97: 21 };
    const r = nextOfficialPercentileDelta(10, partial);
    expect(r!.target).toBe("P50");
  });
});
