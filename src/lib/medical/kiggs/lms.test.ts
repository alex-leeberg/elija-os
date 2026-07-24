import { describe, expect, it } from "vitest";

import {
  Z_PERCENTILES,
  ageInMonths,
  getKiggsTable,
  lmsForAge,
  lmsValue,
  sampleKiggsPercentiles,
} from "./lms";

describe("KiGGS LMS", () => {
  it("lmsValue: L=0 branch is M*exp(S*z)", () => {
    expect(lmsValue(0, 10, 0.1, 0)).toBeCloseTo(10, 5);
    expect(lmsValue(0, 10, 0.1, 1)).toBeCloseTo(10 * Math.exp(0.1), 5);
  });

  it("lmsValue: L!=0 standard Box-Cox", () => {
    // z=0 always returns M.
    expect(lmsValue(-0.3, 20, 0.15, 0)).toBeCloseTo(20, 5);
    expect(lmsValue(1, 20, 0.15, 0)).toBeCloseTo(20, 5);
  });

  it("boys-weight table P50 at 6yr ≈ 20.7 kg (matches hospital printout)", () => {
    const t = getKiggsTable("boys", "weight");
    const { L, M, S } = lmsForAge(t, 72);
    expect(lmsValue(L, M, S, 0)).toBeCloseTo(20.69, 1);
  });

  it("boys-height table P50 at 7yr ≈ 122.5 cm", () => {
    const t = getKiggsTable("boys", "height");
    const { L, M, S } = lmsForAge(t, 84);
    expect(lmsValue(L, M, S, 0)).toBeCloseTo(122.5, 1);
  });

  it("percentile ordering: P3 < P50 < P97 at every sample", () => {
    const t = getKiggsTable("boys", "weight");
    const samples = sampleKiggsPercentiles(t, 60, 96, 6);
    for (const s of samples) {
      expect(s.values.P3).toBeLessThan(s.values.P50);
      expect(s.values.P50).toBeLessThan(s.values.P97);
      expect(s.values.P5).toBeLessThan(s.values.P10);
      expect(s.values.P90).toBeLessThan(s.values.P95);
    }
  });

  it("includes all 9 percentile keys per the hospital legend", () => {
    const keys = Z_PERCENTILES.map((p) => p.key);
    expect(keys).toEqual([
      "P3",
      "P5",
      "P10",
      "P25",
      "P50",
      "P75",
      "P90",
      "P95",
      "P97",
    ]);
  });

  it("lmsForAge clamps to table boundaries", () => {
    const t = getKiggsTable("boys", "weight");
    expect(lmsForAge(t, -10).M).toBe(t.rows[0].M);
    expect(lmsForAge(t, 9999).M).toBe(t.rows[t.rows.length - 1].M);
  });

  it("ageInMonths from DOB", () => {
    const dob = new Date("2018-09-27T00:00:00Z");
    const at = new Date("2026-05-26T00:00:00Z");
    expect(ageInMonths(dob, at)).toBeCloseTo(92, 0);
  });
});
