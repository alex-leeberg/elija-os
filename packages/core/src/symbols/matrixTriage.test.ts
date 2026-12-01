import { describe, expect, it } from "vitest";

import {
  collectMatrixCategories,
  groupWithheldReasons,
  isLowResRow,
  matchesMatrixCategory,
  matchesMatrixFilter,
  matrixFiltersFor,
  summarizeMatrix,
} from "./matrixTriage";

const photo = { isCanonical: true, asset: { contentType: "personal_photo" as const } };
const ai = { isCanonical: true, asset: { contentType: "ai_based" as const } };
const customAi = { isCanonical: false, asset: { contentType: "ai_based" as const } };
const empty = { isCanonical: true, asset: null };

describe("matchesMatrixFilter", () => {
  it("passes everything on 'all'", () => {
    for (const row of [photo, ai, customAi, empty]) {
      expect(matchesMatrixFilter(row, "all")).toBe(true);
    }
  });

  it("isolates rows without an image", () => {
    expect(matchesMatrixFilter(empty, "missing")).toBe(true);
    expect(matchesMatrixFilter(ai, "missing")).toBe(false);
  });

  it("isolates personal photos", () => {
    expect(matchesMatrixFilter(photo, "photo")).toBe(true);
    expect(matchesMatrixFilter(ai, "photo")).toBe(false);
    expect(matchesMatrixFilter(empty, "photo")).toBe(false);
  });

  it("isolates family-only activities", () => {
    expect(matchesMatrixFilter(customAi, "custom")).toBe(true);
    expect(matchesMatrixFilter(ai, "custom")).toBe(false);
  });

  it("treats a missing canonical flag as canonical", () => {
    expect(matchesMatrixFilter({ asset: null }, "custom")).toBe(false);
  });
});

describe("summarizeMatrix", () => {
  it("counts coverage, photos, custom activities and shareable rows", () => {
    expect(summarizeMatrix([photo, ai, customAi, empty])).toEqual({
      total: 4,
      mapped: 3,
      photos: 1,
      nonCanonical: 1,
      canonical: 3,
      steps: 0,
      lowRes: 0,
      shareable: 1,
    });
  });

  it("handles an empty matrix", () => {
    expect(summarizeMatrix([])).toEqual({
      total: 0,
      mapped: 0,
      photos: 0,
      nonCanonical: 0,
      canonical: 0,
      steps: 0,
      lowRes: 0,
      shareable: 0,
    });
  });

  it("never counts a photo as shareable", () => {
    expect(summarizeMatrix([photo, photo]).shareable).toBe(0);
  });
});

describe("groupWithheldReasons", () => {
  it("groups by cause, photos first, with the matching filter", () => {
    const groups = groupWithheldReasons([
      { reason: "not-canonical" as const, conceptKey: "a" },
      { reason: "personal-photo" as const, conceptKey: "b" },
      { reason: "not-canonical" as const, conceptKey: "c" },
    ]);
    expect(groups.map((g) => [g.reason, g.filter, g.items.length])).toEqual([
      ["personal-photo", "photo", 1],
      ["not-canonical", "custom", 2],
    ]);
  });

  it("omits empty causes", () => {
    expect(groupWithheldReasons([{ reason: "personal-photo" as const }])).toHaveLength(1);
    expect(groupWithheldReasons([])).toEqual([]);
  });
});

const stepRow = {
  isCanonical: true,
  parentConceptId: "parent-1",
  tags: ["hygiene"],
  asset: { contentType: "ai_based" as const, resolution: { state: "legacy" as const } },
};

describe("standard / step / low-resolution filters", () => {
  it("splits standard from custom activities", () => {
    expect(matchesMatrixFilter(ai, "standard")).toBe(true);
    expect(matchesMatrixFilter(customAi, "standard")).toBe(false);
  });

  it("isolates micro-step rows", () => {
    expect(matchesMatrixFilter(stepRow, "steps")).toBe(true);
    expect(matchesMatrixFilter(ai, "steps")).toBe(false);
  });

  it("flags artwork below budget and artwork without recorded size", () => {
    expect(isLowResRow(stepRow)).toBe(true);
    expect(isLowResRow({ asset: { resolution: { state: "unknown" } } })).toBe(true);
    expect(isLowResRow({ asset: { resolution: { state: "ok" } } })).toBe(false);
    // A row without any image is not something to re-shoot.
    expect(matchesMatrixFilter(empty, "lowres")).toBe(false);
  });

  it("offers the low-resolution chip to the founder only", () => {
    expect(matrixFiltersFor(false)).not.toContain("lowres");
    expect(matrixFiltersFor(true)).toContain("lowres");
  });

  it("counts steps and low-resolution rows in the summary", () => {
    const summary = summarizeMatrix([stepRow, ai, empty]);
    expect(summary.steps).toBe(1);
    expect(summary.lowRes).toBe(1);
    expect(summary.canonical).toBe(3);
  });
});

describe("categories", () => {
  const rows = [
    { tags: ["hygiene", "morgen"], asset: null },
    { tags: ["hygiene"], asset: null },
    { tags: [" spiel "], asset: null },
    { tags: [], asset: null },
  ];

  it("lists tags by usage, most used first", () => {
    expect(collectMatrixCategories(rows)).toEqual([
      { tag: "hygiene", count: 2 },
      { tag: "morgen", count: 1 },
      { tag: "spiel", count: 1 },
    ]);
  });

  it("matches a row against the picked category, and lets null pass", () => {
    expect(matchesMatrixCategory(rows[0]!, "hygiene")).toBe(true);
    expect(matchesMatrixCategory(rows[2]!, "hygiene")).toBe(false);
    expect(matchesMatrixCategory(rows[3]!, null)).toBe(true);
  });
});
