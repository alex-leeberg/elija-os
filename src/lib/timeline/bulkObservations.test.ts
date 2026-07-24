import { describe, expect, it } from "vitest";

import {
  BIOMETRIC_METRIC_KEYS,
  BULK_MAX_DAYS,
  combineDayAndLocalTimeToIso,
  disabledMetricsForSelection,
  validateBulkSelection,
} from "./bulkObservations";

const NOW = new Date(2026, 4, 25, 12, 0, 0); // 2026-05-25

describe("validateBulkSelection", () => {
  it("rejects an empty selection", () => {
    expect(validateBulkSelection({ dates: [], metricKey: "mood", now: NOW }))
      .toEqual({ kind: "empty" });
  });

  it("rejects more than BULK_MAX_DAYS", () => {
    const dates = Array.from({ length: BULK_MAX_DAYS + 1 }, (_, i) =>
      `2026-01-${String((i % 28) + 1).padStart(2, "0")}-${i}`,
    );
    const res = validateBulkSelection({ dates, metricKey: "mood", now: NOW });
    expect(res?.kind).toBe("too-many");
  });

  it("rejects duplicate days", () => {
    expect(
      validateBulkSelection({
        dates: ["2026-05-20", "2026-05-20"],
        metricKey: "mood",
        now: NOW,
      }),
    ).toEqual({ kind: "duplicate-days" });
  });

  it("blocks biometric on future days", () => {
    const res = validateBulkSelection({
      dates: ["2026-05-20", "2026-06-01"],
      metricKey: "mood",
      now: NOW,
    });
    expect(res).toEqual({
      kind: "biometric-on-future",
      futureDates: ["2026-06-01"],
      metricKey: "mood",
    });
  });

  it("allows forward-looking metric on future days", () => {
    expect(
      validateBulkSelection({
        dates: ["2026-06-01"],
        metricKey: "medication",
        now: NOW,
      }),
    ).toBeNull();
  });

  it("allows past + today biometrics", () => {
    expect(
      validateBulkSelection({
        dates: ["2026-05-01", "2026-05-25"],
        metricKey: "sleep",
        now: NOW,
      }),
    ).toBeNull();
  });
});

describe("disabledMetricsForSelection", () => {
  it("disables biometrics when any future day is in selection", () => {
    const disabled = disabledMetricsForSelection(
      ["2026-05-20", "2026-06-01"],
      NOW,
    );
    for (const key of BIOMETRIC_METRIC_KEYS) expect(disabled.has(key)).toBe(true);
  });

  it("disables nothing when selection is past+today only", () => {
    const disabled = disabledMetricsForSelection(
      ["2026-05-20", "2026-05-25"],
      NOW,
    );
    expect(disabled.size).toBe(0);
  });
});

describe("combineDayAndLocalTimeToIso", () => {
  // These tests assume the runner's local TZ is Europe/Berlin. CI must run in
  // that TZ; see package.json or vitest config. Berlin is UTC+1 in winter
  // (CET) and UTC+2 in summer (CEST).

  it("converts Berlin noon CEST (summer) to 10:00Z", () => {
    // 2026-05-25 is in CEST (UTC+2).
    expect(combineDayAndLocalTimeToIso("2026-05-25", 12, 0)).toBe(
      "2026-05-25T10:00:00.000Z",
    );
  });

  it("converts Berlin noon CET (winter) to 11:00Z", () => {
    // 2026-01-15 is in CET (UTC+1).
    expect(combineDayAndLocalTimeToIso("2026-01-15", 12, 0)).toBe(
      "2026-01-15T11:00:00.000Z",
    );
  });

  it("preserves minute precision", () => {
    expect(combineDayAndLocalTimeToIso("2026-05-25", 14, 37)).toBe(
      "2026-05-25T12:37:00.000Z",
    );
  });

  it("clamps out-of-range hour/minute", () => {
    expect(combineDayAndLocalTimeToIso("2026-05-25", 99, -5)).toBe(
      "2026-05-25T21:00:00.000Z", // 23:00 local CEST → 21:00Z
    );
  });

  it("matches the single-entry combineDayWithTime contract (local→UTC, never literal Z)", () => {
    // Same input as combineDayWithTime in time-picker-drawer.tsx
    const iso = combineDayAndLocalTimeToIso("2026-05-25", 12, 0);
    expect(iso.endsWith("Z")).toBe(true);
    expect(iso).not.toBe("2026-05-25T12:00:00.000Z"); // would be the BUG
  });
});
