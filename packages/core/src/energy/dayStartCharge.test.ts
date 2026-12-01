import { describe, expect, it } from "vitest";

import { computeDayStartCharge } from "./dayStartCharge";

describe("computeDayStartCharge", () => {
  it("starts full without any signals", () => {
    const result = computeDayStartCharge({ today: { sleepRating: null, moodRating: null } });
    expect(result.charge).toBe(100);
    expect(result.source).toBe("default");
    expect(result.reasons).toContain("no_signals");
  });

  it("lowers the start after a bad night", () => {
    const result = computeDayStartCharge({ today: { sleepRating: 1, moodRating: 3 } });
    expect(result.charge).toBe(60);
    expect(result.reasons).toContain("sleep_poor");
    expect(result.source).toBe("logbook");
  });

  it("applies the burnout trend after three weak days", () => {
    const weak = { sleepRating: 2, moodRating: 2 };
    const result = computeDayStartCharge({ today: weak, history: [weak, weak] });
    expect(result.reasons).toContain("burnout_trend");
    expect(result.charge).toBe(51);
  });

  it("blends Apple Health readiness 60/40", () => {
    const result = computeDayStartCharge({
      today: { sleepRating: 3, moodRating: 3 },
      readinessScore: 40,
    });
    // logbook 85 * 0.6 + 40 * 0.4 = 67
    expect(result.charge).toBe(67);
    expect(result.source).toBe("logbook_health");
    expect(result.reasons).toContain("health_lowered");
  });

  it("uses readiness alone when the logbook is empty", () => {
    const result = computeDayStartCharge({
      today: { sleepRating: null, moodRating: null },
      readinessScore: 55,
    });
    expect(result.charge).toBe(55);
  });

  it("honours a parent override above everything", () => {
    const result = computeDayStartCharge({
      today: { sleepRating: 1, moodRating: 1 },
      readinessScore: 10,
      manualLevel: 83,
    });
    expect(result.charge).toBe(83);
    expect(result.source).toBe("manual");
  });
});

describe("computeDayStartCharge components", () => {
  const sum = (r: ReturnType<typeof computeDayStartCharge>) =>
    100 + (r.components ?? []).reduce((a, c) => a + c.delta, 0);

  it("books mixed sleep as −10 and low mood as −12", () => {
    const r = computeDayStartCharge({ today: { sleepRating: 3, moodRating: 2 } });
    expect(r.components).toEqual([
      { kind: "sleep", value: 3, delta: -10 },
      { kind: "mood", value: 2, delta: -12 },
    ]);
    expect(sum(r)).toBe(r.charge);
  });

  it("books the burnout trend as −15", () => {
    const weak = { sleepRating: 2, moodRating: 2 };
    const r = computeDayStartCharge({ today: weak, history: [weak, weak] });
    expect(r.components?.find((c) => c.kind === "burnout")?.delta).toBe(-15);
    expect(sum(r)).toBe(r.charge);
  });

  it("books a neutral logbook entry as zero", () => {
    const r = computeDayStartCharge({ today: { sleepRating: 4, moodRating: 4 } });
    expect(r.reasons).toEqual(["logbook_neutral"]);
    expect(r.components?.every((c) => c.delta === 0)).toBe(true);
  });

  it("books the health blend so parts still sum to the start", () => {
    const r = computeDayStartCharge({ today: { sleepRating: 3, moodRating: 3 }, readinessScore: 40 });
    expect(r.components?.find((c) => c.kind === "health")?.delta).toBe(-18);
    expect(sum(r)).toBe(67);
  });

  it("has no parts for a manual start", () => {
    const r = computeDayStartCharge({ today: { sleepRating: 1, moodRating: 1 }, manualLevel: 70 });
    expect(r.components).toBeUndefined();
  });
});
