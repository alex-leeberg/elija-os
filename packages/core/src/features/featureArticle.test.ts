import { describe, expect, it } from "vitest";

import { buildArticleSections, dedupeArticleMedia, pickLocaleRow } from "./featureArticle";

describe("dedupeArticleMedia", () => {
  it("keeps the first occurrence of an image and drops later duplicates", () => {
    const out = dedupeArticleMedia([
      { kind: "image", path: "a.jpg" },
      { kind: "image", path: "b.jpg" },
      { kind: "image", path: "a.jpg" },
    ]);
    expect(out).toEqual([
      { kind: "image", path: "a.jpg" },
      { kind: "image", path: "b.jpg" },
    ]);
  });

  it("dedupes studies independently of images", () => {
    const out = dedupeArticleMedia([
      { kind: "study", studySlug: "s1" },
      { kind: "image", path: "s1" },
      { kind: "study", studySlug: "s1" },
    ]);
    expect(out).toHaveLength(2);
  });

  it("returns an empty list unchanged", () => {
    expect(dedupeArticleMedia([])).toEqual([]);
  });
});

describe("buildArticleSections", () => {
  const order = ["hub-kid", "hub-plan", "hub-brain"] as const;

  it("groups features in hub order and drops empty sections", () => {
    const sections = buildArticleSections(
      order,
      [{ hubSlug: "hub-brain" }, { hubSlug: "hub-kid" }],
      new Map(),
    );
    expect(sections.map((s) => s.hubSlug)).toEqual(["hub-kid", "hub-brain"]);
  });

  it("keeps a section that only has media", () => {
    const sections = buildArticleSections(order, [], new Map([["hub-plan", ["img"]]]));
    expect(sections).toEqual([{ hubSlug: "hub-plan", features: [], media: ["img"] }]);
  });

  it("ignores media for hubs outside the order", () => {
    const sections = buildArticleSections(order, [], new Map([["hub-unknown", ["img"]]]));
    expect(sections).toEqual([]);
  });
});

describe("pickLocaleRow", () => {
  it("prefers the exact locale", () => {
    expect(pickLocaleRow([{ locale: "de" }, { locale: "en" }], "en")).toEqual({ locale: "en" });
  });

  it("falls back to German when the translation is missing", () => {
    expect(pickLocaleRow([{ locale: "de" }], "en")).toEqual({ locale: "de" });
  });

  it("returns null when nothing matches", () => {
    expect(pickLocaleRow([{ locale: "fr" }], "en")).toBeNull();
  });
});
