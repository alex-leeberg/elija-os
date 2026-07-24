import { describe, expect, it } from "vitest";

import {
  extractHAESleep,
  flattenHAE,
  normalizeObservedAt,
} from "@/routes/api/public/ingest/apple-health";

describe("normalizeObservedAt", () => {
  it("passes through ISO", () => {
    expect(normalizeObservedAt("2026-05-17T10:00:00+02:00")).toBe(
      "2026-05-17T10:00:00+02:00",
    );
  });
  it("normalizes HAE space+offset format", () => {
    expect(normalizeObservedAt("2026-05-17 10:00:00 +0200")).toBe(
      "2026-05-17T10:00:00+02:00",
    );
  });
});

describe("flattenHAE — SpO2 normalization & guards", () => {
  it("scales fraction (0.97) to percent (97)", () => {
    const out = flattenHAE({
      data: {
        metrics: [
          {
            name: "oxygen_saturation",
            units: "%",
            data: [{ date: "2026-05-17T10:00:00Z", qty: 0.97 }],
          },
        ],
      },
    });
    expect(out.samples).toHaveLength(1);
    expect(out.samples[0].key).toBe("spo2");
    expect(out.samples[0].value).toBeCloseTo(97, 5);
    expect(out.unknownMetrics).toEqual([]);
  });

  it("leaves already-percent SpO2 (97) untouched", () => {
    const out = flattenHAE({
      data: {
        metrics: [
          {
            name: "oxygen_saturation",
            units: "%",
            data: [{ date: "2026-05-17T10:00:00Z", qty: 97 }],
          },
        ],
      },
    });
    expect(out.samples[0].value).toBe(97);
  });

  it("drops out-of-range SpO2 (0, 50, 120)", () => {
    const out = flattenHAE({
      data: {
        metrics: [
          {
            name: "oxygen_saturation",
            data: [
              { date: "2026-05-17T10:00:00Z", qty: 0 },
              { date: "2026-05-17T10:01:00Z", qty: 50 },
              { date: "2026-05-17T10:02:00Z", qty: 120 },
              { date: "2026-05-17T10:03:00Z", qty: 96 },
            ],
          },
        ],
      },
    });
    expect(out.samples).toHaveLength(1);
    expect(out.samples[0].value).toBe(96);
  });

  it("accepts German SpO2 metric name", () => {
    const out = flattenHAE({
      data: {
        metrics: [
          {
            name: "Blutsauerstoffsättigung",
            units: "%",
            data: [{ date: "2026-05-17T10:00:00Z", qty: 96 }],
          },
        ],
      },
    });
    expect(out.samples).toHaveLength(1);
    expect(out.samples[0].key).toBe("spo2");
    expect(out.unknownMetrics).toEqual([]);
  });

  it("reports unknown metric names without breaking known ones", () => {
    const out = flattenHAE({
      data: {
        metrics: [
          {
            name: "heart_rate",
            data: [{ date: "2026-05-17T10:00:00Z", qty: 78 }],
          },
          {
            name: "vo2_max_imaginary",
            data: [{ date: "2026-05-17T10:00:00Z", qty: 42 }],
          },
          {
            name: "stehende_bewegung", // German made-up key for telemetry test
            data: [{ date: "2026-05-17T10:00:00Z", qty: 1 }],
          },
        ],
      },
    });
    expect(out.samples).toHaveLength(1);
    expect(out.samples[0].key).toBe("heart_rate");
    expect(out.unknownMetrics).toEqual(["stehende_bewegung", "vo2_max_imaginary"]);
  });

  it("skips sleep_analysis in numeric path", () => {
    const out = flattenHAE({
      data: {
        metrics: [
          {
            name: "sleep_analysis",
            data: [{ startDate: "2026-05-17T02:00:00Z", value: "Deep" }],
          },
        ],
      },
    });
    expect(out.samples).toHaveLength(0);
    expect(out.unknownMetrics).toEqual([]);
  });
});

describe("extractHAESleep — phase mapping", () => {
  it("maps English HAE phase labels to lowercase tokens", () => {
    const out = extractHAESleep({
      data: {
        metrics: [
          {
            name: "sleep_analysis",
            data: [
              { startDate: "2026-05-17T01:00:00Z", value: "InBed" },
              { startDate: "2026-05-17T02:00:00Z", value: "Core" },
              { startDate: "2026-05-17T03:00:00Z", value: "Deep" },
              { startDate: "2026-05-17T04:00:00Z", value: "REM" },
              { startDate: "2026-05-17T05:00:00Z", value: "Awake" },
            ],
          },
        ],
      },
    });
    expect(out.map((s) => s.phase)).toEqual([
      "in_bed_awake",
      "core",
      "deep",
      "rem",
      "awake",
    ]);
    expect(out.every((s) => s.key === "sleep_phase")).toBe(true);
  });

  it("maps German HAE phase labels (Kern/Tief/Wach/REM/Im Bett)", () => {
    const out = extractHAESleep({
      data: {
        metrics: [
          {
            name: "sleep_analysis",
            data: [
              { startDate: "2026-05-17T01:00:00Z", value: "Im Bett" },
              { startDate: "2026-05-17T02:00:00Z", value: "Kern" },
              { startDate: "2026-05-17T03:00:00Z", value: "Tief" },
              { startDate: "2026-05-17T04:00:00Z", value: "REM" },
              { startDate: "2026-05-17T05:00:00Z", value: "Wach" },
            ],
          },
        ],
      },
    });
    expect(out.map((s) => s.phase)).toEqual([
      "in_bed_awake",
      "core",
      "deep",
      "rem",
      "awake",
    ]);
  });

  it("strips HKCategoryValueSleepAnalysis prefix from raw Apple values", () => {
    const out = extractHAESleep({
      data: {
        metrics: [
          {
            name: "sleep_analysis",
            data: [
              { startDate: "2026-05-17T02:00:00Z", value: "HKCategoryValueSleepAnalysisAsleepDeep" },
            ],
          },
        ],
      },
    });
    // Falls back to lowercased raw token; we don't try to parse further.
    expect(out[0].phase).toBe("asleepdeep");
  });

  it("computes duration in minutes from startDate/endDate", () => {
    const out = extractHAESleep({
      data: {
        metrics: [
          {
            name: "sleep_analysis",
            data: [
              {
                startDate: "2026-05-17T02:00:00Z",
                endDate: "2026-05-17T02:30:00Z",
                value: "Deep",
              },
              {
                startDate: "2026-05-17T02:30:00Z",
                endDate: "2026-05-17T03:45:00Z",
                value: "Core",
              },
              {
                // Missing endDate → default 1
                startDate: "2026-05-17T03:45:00Z",
                value: "REM",
              },
            ],
          },
        ],
      },
    });
    expect(out.map((s) => s.durationMinutes)).toEqual([30, 75, 1]);
  });

  it("caps absurd durations at 720 minutes", () => {
    const out = extractHAESleep({
      data: {
        metrics: [
          {
            name: "sleep_analysis",
            data: [
              {
                startDate: "2026-05-17T02:00:00Z",
                endDate: "2026-05-19T02:00:00Z", // 48h
                value: "Deep",
              },
            ],
          },
        ],
      },
    });
    expect(out[0].durationMinutes).toBe(720);
  });

  it("returns empty when no sleep_analysis metric is present", () => {
    expect(
      extractHAESleep({
        data: {
          metrics: [
            { name: "heart_rate", data: [{ date: "2026-05-17T10:00:00Z", qty: 80 }] },
          ],
        },
      }),
    ).toEqual([]);
  });
});
