import { describe, expect, it } from "vitest";

import type { FeatureArticleSection } from "@/lib/cms.types";
import { splitFeatureSectionMedia } from "./featureArticleLayout";

const image = (path: string): FeatureArticleSection["media"][number] => ({
  kind: "image",
  path,
  caption: null,
  url: null,
  publicUrl: null,
});
const study: FeatureArticleSection["media"][number] = {
  kind: "study",
  studySlug: "study-a",
  title: "Study",
  whyTitle: null,
  problemTags: [],
  impactRank: null,
  journal: null,
  year: null,
  coverUrl: null,
  contentLocale: "de",
};

describe("splitFeatureSectionMedia", () => {
  it("places the first image before feature cards and preserves the remaining order", () => {
    const result = splitFeatureSectionMedia([study, image("first"), image("second")]);
    expect(result.lead).toMatchObject({ kind: "image", path: "first" });
    expect(result.rest).toEqual([study, image("second")]);
  });

  it("keeps study-only media after the feature cards", () => {
    expect(splitFeatureSectionMedia([study])).toEqual({ lead: null, rest: [study] });
  });
});