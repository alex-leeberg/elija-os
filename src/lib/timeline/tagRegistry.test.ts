import { describe, expect, it } from "vitest";

import {
  buildTagBar,
  supportsDeepFilter,
  TIER_B_METRIC_KEYS,
} from "./tagRegistry";
import { CreateCustomMetricSchema } from "@/server/customMetrics.functions";
import { deriveCustomMetricKey } from "@/server/customMetrics.server";

describe("buildTagBar", () => {
  it("emits synthetic + Tier A chips first and dedupes mood/sleep DB rows", () => {
    const tags = buildTagBar({
      conceptTags: [],
      dbMetrics: [
        { key: "mood", label: "Mood (DB)", category: null, unit: null },
        { key: "sleep", label: "Sleep (DB)", category: null, unit: "h" },
      ],
    });
    const ids = tags.map((t) => t.id);
    // synthetic order preserved
    expect(ids.slice(0, 6)).toEqual([
      "meltdown",
      "clinic",
      "holiday",
      "document",
      "medical",
      "planner",
    ]);
    // mood + sleep present exactly once, marked Tier A
    expect(ids.filter((i) => i === "mood")).toHaveLength(1);
    expect(ids.filter((i) => i === "sleep")).toHaveLength(1);
    expect(tags.find((t) => t.id === "mood")?.tier).toBe("A");
  });

  it("promotes weight/height/heart_rate/sleep_score to Tier B even before DB resolves", () => {
    const tags = buildTagBar({ conceptTags: [], dbMetrics: [] });
    for (const key of TIER_B_METRIC_KEYS) {
      const tag = tags.find((t) => t.id === key);
      expect(tag, `${key} promoted`).toBeDefined();
      expect(tag?.tier).toBe("B");
      expect(supportsDeepFilter(tag!)).toBe(true);
    }
  });

  it("renders remaining DB metrics as Tier C presence-only chips", () => {
    const tags = buildTagBar({
      conceptTags: [],
      dbMetrics: [
        { key: "spo2", label: "Blood Oxygen", category: "vital", unit: "%" },
        { key: "glucose", label: "Glucose", category: "vital", unit: "mg/dL" },
      ],
    });
    const spo2 = tags.find((t) => t.id === "spo2");
    expect(spo2?.tier).toBe("C");
    expect(supportsDeepFilter(spo2!)).toBe(false);
  });

  it("appends concept tags last and dedupes against existing ids", () => {
    const tags = buildTagBar({
      conceptTags: ["protein", "mood"],
      dbMetrics: [],
    });
    const concept = tags.filter((t) => t.kind === "concept");
    expect(concept.map((t) => t.id)).toEqual(["protein"]);
  });
});

describe("CreateCustomMetricSchema", () => {
  const base = {
    accessToken: "tok",
    label: "Reflux",
    category: "bodily" as const,
    unit: null,
    iconName: null,
  };

  it("accepts a clean payload", () => {
    expect(() => CreateCustomMetricSchema.parse(base)).not.toThrow();
  });

  it("rejects empty / oversized labels", () => {
    expect(() => CreateCustomMetricSchema.parse({ ...base, label: "" })).toThrow();
    expect(() =>
      CreateCustomMetricSchema.parse({ ...base, label: "x".repeat(61) }),
    ).toThrow();
  });

  it("rejects an unknown category (e.g. medication slips in)", () => {
    expect(() =>
      CreateCustomMetricSchema.parse({ ...base, category: "medication" as never }),
    ).toThrow();
  });

  it("rejects junk in the unit field", () => {
    expect(() =>
      CreateCustomMetricSchema.parse({ ...base, unit: "<script>" }),
    ).toThrow();
  });
});

describe("deriveCustomMetricKey", () => {
  it("slugifies, prefixes, and suffixes for uniqueness", () => {
    const a = deriveCustomMetricKey("Reflux Severity!");
    expect(a.startsWith("cm_reflux_severity_")).toBe(true);
    expect(a).toMatch(/^cm_[a-z0-9_]+_[a-z0-9]{6}$/);
  });

  it("falls back to a generic base when label is non-ascii only", () => {
    const a = deriveCustomMetricKey("😀😀");
    expect(a.startsWith("cm_metric_")).toBe(true);
  });
});
