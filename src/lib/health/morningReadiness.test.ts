import { describe, it, expect } from "vitest";
import { computeMorningReadiness } from "./morningReadiness";

describe("computeMorningReadiness", () => {
  it("returns mid-range when inputs are unknown", () => {
    const r = computeMorningReadiness({ sleepMinutes: null });
    expect(r.score).toBe(70);
    expect(r.cap).toBe("high");
    expect(r.reasons).toContain("sleep_unknown");
  });

  it("punishes very short sleep into 'low' cap", () => {
    const r = computeMorningReadiness({ sleepMinutes: 360 });
    expect(r.score).toBeLessThanOrEqual(45);
    expect(r.cap).toBe("low");
    expect(r.reasons).toContain("sleep_short");
  });

  it("rewards long sleep + high HRV", () => {
    const r = computeMorningReadiness({
      sleepMinutes: 620,
      hrvLast: 60,
      hrvBaseline: 50,
    });
    expect(r.score).toBeGreaterThanOrEqual(75);
    expect(r.cap).toBe("high");
  });

  it("flags low HRV", () => {
    const r = computeMorningReadiness({
      sleepMinutes: 540,
      hrvLast: 30,
      hrvBaseline: 50,
    });
    expect(r.reasons).toContain("hrv_low");
    expect(r.score).toBeLessThan(70);
  });

  it("blends Apple Sleep Score", () => {
    const baseline = computeMorningReadiness({ sleepMinutes: 540 }).score;
    const blended = computeMorningReadiness({
      sleepMinutes: 540,
      sleepScore: 40,
    }).score;
    expect(blended).toBeLessThan(baseline);
  });

  it("clamps to 0..100", () => {
    const low = computeMorningReadiness({
      sleepMinutes: 100,
      hrvLast: 5,
      hrvBaseline: 60,
    });
    expect(low.score).toBeGreaterThanOrEqual(0);
    const high = computeMorningReadiness({
      sleepMinutes: 700,
      hrvLast: 100,
      hrvBaseline: 50,
      sleepScore: 100,
    });
    expect(high.score).toBeLessThanOrEqual(100);
  });
});
