/**
 * Pillar 2 — bear-agent health tools.
 *
 * Pure unit tests for the argument normalizer and the embedding formatter.
 * Tool dispatching through Supabase is exercised by integration; here we lock
 * the parsing + text shape so the LLM gets stable I/O.
 */
import { describe, expect, it } from "vitest";

import { normalizeHealthQueryArgs } from "./bearAgent.server";
import { buildHealthObservationText } from "./memory.server";

describe("normalizeHealthQueryArgs", () => {
  it("lowercases metric key and clamps limit into 1..30", () => {
    expect(normalizeHealthQueryArgs({ metricKey: "WEIGHT", limit: 999 })).toEqual({
      metricKey: "weight",
      fromDate: null,
      toDate: null,
      limit: 30,
    });
    expect(normalizeHealthQueryArgs({ metricKey: "Height", limit: 0 }).limit).toBe(1);
  });

  it("accepts only ISO YYYY-MM-DD date strings", () => {
    const ok = normalizeHealthQueryArgs({
      metricKey: "weight",
      fromDate: "2026-05-01",
      toDate: "2026-05-24",
      limit: 5,
    });
    expect(ok.fromDate).toBe("2026-05-01");
    expect(ok.toDate).toBe("2026-05-24");

    const bad = normalizeHealthQueryArgs({
      metricKey: "weight",
      fromDate: "May 1",
      toDate: "",
      limit: 5,
    });
    expect(bad.fromDate).toBeNull();
    expect(bad.toDate).toBeNull();
  });

  it("defaults limit to 10 when missing/invalid", () => {
    expect(normalizeHealthQueryArgs({ metricKey: "weight" }).limit).toBe(10);
    expect(normalizeHealthQueryArgs({ metricKey: "weight", limit: "nope" }).limit).toBe(10);
  });
});

describe("buildHealthObservationText", () => {
  it("formats numeric observations with unit", () => {
    expect(
      buildHealthObservationText({
        observed_at: "2026-05-24T10:00:00.000Z",
        value_numeric: 19.75,
        value_text: null,
        unit: "kg",
        health_metric_types: { key: "weight" },
      }),
    ).toBe("Health 2026-05-24 · weight 19.75 kg");
  });

  it("falls back to value_text when numeric is null", () => {
    expect(
      buildHealthObservationText({
        observed_at: "2026-05-24T10:00:00.000Z",
        value_numeric: null,
        value_text: "soft",
        unit: null,
        health_metric_types: { key: "bowel_movement" },
      }),
    ).toBe("Health 2026-05-24 · bowel_movement soft");
  });

  it("uses placeholders when fields are missing", () => {
    expect(
      buildHealthObservationText({
        observed_at: null,
        value_numeric: null,
        value_text: null,
        unit: null,
      }),
    ).toBe("Health — · metric —");
  });
});
