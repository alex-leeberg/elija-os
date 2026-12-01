import { describe, expect, it } from "vitest";

import {
  cleanFeatureBody,
  cleanFeatureLine,
  coerceFeatureColor,
  coerceFeatureIcon,
  denseFeatureOrder,
  featureTeaser,
  groupFeaturesByHub,
  isFeatureSlug,
  moveFeature,
  normalizeFeatureStudies,
  pickTopFeatures,
  sortFeatures,
  splitFeatureArchive,
} from "./featureItems";

describe("featureItems", () => {
  it("falls back instead of throwing on unknown icon/colour keys", () => {
    expect(coerceFeatureColor("energy")).toBe("energy");
    expect(coerceFeatureColor("neon")).toBe("structure");
    expect(coerceFeatureIcon("talk")).toBe("talk");
    expect(coerceFeatureIcon(42)).toBe("sparkle");
  });

  it("cleans single-line and body copy", () => {
    expect(cleanFeatureLine("  Talker   mit\nSuperkräften ", 60)).toBe("Talker mit Superkräften");
    expect(cleanFeatureLine(null, 10)).toBe("");
    expect(cleanFeatureBody("  a\r\n\r\nb  ")).toBe("a\n\nb");
  });

  it("validates slugs and study lists", () => {
    expect(isFeatureSlug("talker-superkraefte")).toBe(true);
    expect(isFeatureSlug("Talker Superkräfte")).toBe(false);
    expect(normalizeFeatureStudies(["a-b", "a-b", "BAD SLUG", "c", 7, "d", "e", "f"])).toEqual([
      "a-b",
      "c",
      "d",
      "e",
    ]);
  });

  it("sorts by explicit order with a stable name tiebreak", () => {
    const rows = [
      { sortOrder: 10, headline: "B" },
      { sortOrder: 0, headline: "C" },
      { sortOrder: 10, headline: "A" },
    ];
    expect(sortFeatures(rows).map((r) => r.headline)).toEqual(["C", "A", "B"]);
  });

  it("fills the top three from ranks first, then from order", () => {
    const rows = [
      { topRank: null, sortOrder: 0, headline: "First" },
      { topRank: 2, sortOrder: 90, headline: "Ranked two" },
      { topRank: 1, sortOrder: 80, headline: "Ranked one" },
      { topRank: null, sortOrder: 10, headline: "Second" },
    ];
    expect(pickTopFeatures(rows).map((r) => r.headline)).toEqual([
      "Ranked one",
      "Ranked two",
      "First",
    ]);
  });

  it("groups by hub in the requested order, unknown hubs last", () => {
    const rows = [
      { hubSlug: "hub-plan", sortOrder: 0, headline: "P" },
      { hubSlug: "hub-mystery", sortOrder: 0, headline: "M" },
      { hubSlug: "hub-kid", sortOrder: 0, headline: "K" },
    ];
    expect(groupFeaturesByHub(rows, ["hub-kid", "hub-plan"]).map((g) => g.hubSlug)).toEqual([
      "hub-kid",
      "hub-plan",
      "hub-mystery",
    ]);
  });

  it("reorders and re-indexes densely", () => {
    const items = [{ slug: "a" }, { slug: "b" }, { slug: "c" }];
    expect(moveFeature(items, 2, -1).map((i) => i.slug)).toEqual(["a", "c", "b"]);
    expect(moveFeature(items, 0, -1)).toBe(items);
    expect(denseFeatureOrder(items)).toEqual([
      { slug: "a", sortOrder: 0 },
      { slug: "b", sortOrder: 10 },
      { slug: "c", sortOrder: 20 },
    ]);
  });

  it("teases the first paragraph without markdown noise", () => {
    expect(featureTeaser("## Heading\n**bold** text\n\nSecond paragraph")).toBe(
      "Heading bold text",
    );
    expect(featureTeaser("x".repeat(200), 20).endsWith("…")).toBe(true);
  });
});

describe("splitFeatureArchive", () => {
  it("keeps live cards first and archived cards apart", () => {
    const rows = [
      { slug: "a", archivedAt: null },
      { slug: "b", archivedAt: "2026-09-10T10:00:00.000Z" },
      { slug: "c" },
    ];
    const { active, archived } = splitFeatureArchive(rows);
    expect(active.map((row) => row.slug)).toEqual(["a", "c"]);
    expect(archived.map((row) => row.slug)).toEqual(["b"]);
  });
});
