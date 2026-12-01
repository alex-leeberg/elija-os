import { describe, expect, it } from "vitest";

import {
  buildNudgeIdempotencyKey,
  buildNudgeTitle,
  buildStaleNudgeBody,
  formatBerlinDateDe,
  isMetricStale,
  shouldSuppressDailyPulse,
} from "./staleMetricNudges.logic";

describe("shouldSuppressDailyPulse", () => {
  it("returns false when no entry exists", () => {
    expect(shouldSuppressDailyPulse(null)).toBe(false);
  });
  it("returns false when only sleep is logged", () => {
    expect(shouldSuppressDailyPulse({ sleep_rating: 4, mood_rating: null })).toBe(false);
  });
  it("returns false when only mood is logged", () => {
    expect(shouldSuppressDailyPulse({ sleep_rating: null, mood_rating: 3 })).toBe(false);
  });
  it("returns true when both sleep and mood are logged", () => {
    expect(shouldSuppressDailyPulse({ sleep_rating: 4, mood_rating: 3 })).toBe(true);
  });
});

describe("isMetricStale", () => {
  const now = new Date("2026-05-24T12:00:00Z");
  it("treats missing observation as stale", () => {
    const r = isMetricStale({ lastObservedAt: null, now, cadenceDays: 3 });
    expect(r.stale).toBe(true);
    expect(r.daysSince).toBe(Number.POSITIVE_INFINITY);
  });
  it("is fresh when within cadence", () => {
    const r = isMetricStale({
      lastObservedAt: "2026-05-22T12:00:00Z", // 2 days ago
      now,
      cadenceDays: 3,
    });
    expect(r.stale).toBe(false);
    expect(r.daysSince).toBe(2);
  });
  it("is stale at cadence boundary", () => {
    const r = isMetricStale({
      lastObservedAt: "2026-05-21T12:00:00Z", // 3 days
      now,
      cadenceDays: 3,
    });
    expect(r.stale).toBe(true);
    expect(r.daysSince).toBe(3);
  });
  it("handles invalid dates as stale", () => {
    const r = isMetricStale({ lastObservedAt: "not-a-date", now, cadenceDays: 3 });
    expect(r.stale).toBe(true);
  });
});

describe("buildStaleNudgeBody", () => {
  it("includes value, German date, unit and day count", () => {
    const s = buildStaleNudgeBody({
      metricLabelDe: "Gewicht",
      lastDateIso: "2026-05-21T08:30:00Z",
      lastValue: 19.75,
      unit: "kg",
      daysSince: 4,
      childName: "Lukas",
    });
    expect(s).toContain("Lukas' Gewicht");
    expect(s).toContain("19,75 kg");
    expect(s).toContain("4 Tage her");
    expect(s).toContain("21.05.2026");
    expect(s.startsWith("Erinnerung:")).toBe(true);
  });
  it("falls back when no prior measurement exists", () => {
    const s = buildStaleNudgeBody({
      metricLabelDe: "Gewicht",
      lastDateIso: null,
      lastValue: null,
      unit: "kg",
      daysSince: Number.POSITIVE_INFINITY,
    });
    expect(s).toContain("Noch kein Gewicht");
  });
  it("formats integers without trailing comma", () => {
    const s = buildStaleNudgeBody({
      metricLabelDe: "Gewicht",
      lastDateIso: "2026-05-20T00:00:00Z",
      lastValue: 20,
      unit: "kg",
      daysSince: 4,
    });
    expect(s).toContain("20 kg");
  });
});

describe("buildNudgeTitle", () => {
  it("appends German action verb", () => {
    expect(buildNudgeTitle("Gewicht")).toBe("Gewicht eintragen");
  });
});

describe("buildNudgeIdempotencyKey", () => {
  it("is deterministic per (family, metric, date)", () => {
    const a = buildNudgeIdempotencyKey({ familyId: "F1", metricKey: "weight", dateIso: "2026-05-24" });
    const b = buildNudgeIdempotencyKey({ familyId: "F1", metricKey: "weight", dateIso: "2026-05-24" });
    expect(a).toBe(b);
  });
  it("varies by date", () => {
    const a = buildNudgeIdempotencyKey({ familyId: "F1", metricKey: "weight", dateIso: "2026-05-24" });
    const b = buildNudgeIdempotencyKey({ familyId: "F1", metricKey: "weight", dateIso: "2026-05-23" });
    expect(a).not.toBe(b);
  });
});

describe("formatBerlinDateDe", () => {
  it("formats UTC midnight in Berlin TZ", () => {
    expect(formatBerlinDateDe("2026-05-21T00:00:00Z")).toBe("21.05.2026");
  });
});
