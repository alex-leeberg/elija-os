/**
 * Phase 3D — KiGGS percentile trend detection.
 *
 * Uses the production helper `detectPercentileTrend` against synthetic
 * observation series. Pure math, no Supabase.
 */
import { describe, expect, it } from "vitest";

import {
  detectPercentileTrend,
  type MedicalObservation,
} from "@/server/bearAgent.medicalContext.server";

const mk = (date: string, percentile: MedicalObservation["percentile"]): MedicalObservation => ({
  date,
  observedAt: `${date}T10:00:00Z`,
  valueNumeric: 20,
  unit: "kg",
  source: "ocr_drive",
  originLabel: "test",
  percentile,
});

describe("KiGGS — percentile band trend", () => {
  it("flags a P75 → P25 drop as a 'dropping' trend (>=2 bands)", () => {
    // observations are newest-first by convention
    const trend = detectPercentileTrend([mk("2026-05-01", "P25"), mk("2025-05-01", "P75")]);
    expect(trend?.direction).toBe("dropping");
    expect(trend?.bandDelta).toBeLessThanOrEqual(-2);
  });

  it("flags a P25 → P75 rise as 'rising' and a single-band move as 'stable'", () => {
    const rising = detectPercentileTrend([mk("2026-05-01", "P75"), mk("2025-05-01", "P25")]);
    expect(rising?.direction).toBe("rising");
    const stable = detectPercentileTrend([mk("2026-05-01", "P50"), mk("2025-05-01", "P25")]);
    expect(stable?.direction).toBe("stable");
  });
});
