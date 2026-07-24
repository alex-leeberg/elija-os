/**
 * Unit tests for the pure pieces of the custom-metric flow:
 *   - `deriveCustomMetricKey` slug + suffix generation
 *   - `CreateCustomMetricSchema` Zod input validation
 *
 * No DB / no React / no Vaul — this exercises the brain, not the face.
 */
import { describe, expect, it } from "vitest";

import { deriveCustomMetricKey } from "@/server/customMetrics.server";
import { CreateCustomMetricSchema } from "@/server/customMetrics.functions";

describe("deriveCustomMetricKey", () => {
  it("slugifies the label with a cm_ prefix and random suffix", () => {
    const key = deriveCustomMetricKey("Bowel Notes");
    expect(key).toMatch(/^cm_bowel_notes_[a-z0-9]{6}$/);
  });

  it("strips non a-z0-9_ characters and lowercases", () => {
    const key = deriveCustomMetricKey("Blood Pressure (Systolic)!");
    expect(key).toMatch(/^cm_blood_pressure_systolic_[a-z0-9]{6}$/);
  });

  it("falls back to 'metric' when label has no usable chars", () => {
    const key = deriveCustomMetricKey("///");
    expect(key).toMatch(/^cm_metric_[a-z0-9]{6}$/);
  });

  it("truncates very long slugs to 32 chars before the suffix", () => {
    const long = "a".repeat(200);
    const key = deriveCustomMetricKey(long);
    const stripped = key.replace(/^cm_/, "").replace(/_[a-z0-9]{6}$/, "");
    expect(stripped.length).toBeLessThanOrEqual(32);
  });

  it("generates a different suffix on each call", () => {
    const a = deriveCustomMetricKey("Same Label");
    const b = deriveCustomMetricKey("Same Label");
    expect(a).not.toBe(b);
  });
});

describe("CreateCustomMetricSchema", () => {
  const baseValid = {
    accessToken: "tok",
    label: "Energy",
    category: "custom" as const,
    unit: null,
    iconName: null,
  };

  it("accepts a minimally valid payload", () => {
    expect(() => CreateCustomMetricSchema.parse(baseValid)).not.toThrow();
  });

  it("rejects empty labels", () => {
    expect(() => CreateCustomMetricSchema.parse({ ...baseValid, label: "   " })).toThrow();
  });

  it("rejects labels longer than 60 chars", () => {
    expect(() =>
      CreateCustomMetricSchema.parse({ ...baseValid, label: "x".repeat(61) }),
    ).toThrow();
  });

  it("accepts the four supported categories", () => {
    for (const c of ["vital", "bodily", "growth", "custom"] as const) {
      expect(() => CreateCustomMetricSchema.parse({ ...baseValid, category: c })).not.toThrow();
    }
  });

  it("rejects an unknown category (e.g. medication)", () => {
    expect(() =>
      CreateCustomMetricSchema.parse({ ...baseValid, category: "medication" as never }),
    ).toThrow();
  });

  it("allows common unit characters (kg, mg/dL, %, °C)", () => {
    for (const u of ["kg", "mg/dL", "%", "°C", "bpm", "L/min"]) {
      expect(() =>
        CreateCustomMetricSchema.parse({ ...baseValid, unit: u }),
      ).not.toThrow();
    }
  });

  it("rejects unit strings with disallowed punctuation", () => {
    expect(() => CreateCustomMetricSchema.parse({ ...baseValid, unit: "kg;DROP" })).toThrow();
  });

  it("requires a non-empty access token", () => {
    expect(() =>
      CreateCustomMetricSchema.parse({ ...baseValid, accessToken: "" }),
    ).toThrow();
  });
});
