import { describe, expect, it } from "vitest";

import { FEATURE_CATALOG } from "./featureCatalog";
import {
  assertFeaturePageTone,
  collectToneViolations,
  featurePageToneEntries,
  findToneViolation,
  findStudyContextViolation,
  STUDY_CONTEXT_TONE,
} from "./featureToneRules";

function documentWith(overrides: Partial<{ caption: string; eyebrow: string; hero: string }> = {}) {
  return {
    locales: {
      de: {
        hero: { headline: overrides.hero ?? "Er sagt es.", subheadline: "Der Tag versteht es." },
        sections: [{ slotKey: "top", eyebrow: overrides.eyebrow ?? "Überblick", headline: "Was Elija tut", bodyMd: "Text" }],
        features: [{ slug: "kid-view", headline: "Kinderansicht", subheadline: "Ein Bild pro Schritt", bodyMd: "Text" }],
        media: [{ pageSlug: "hub-kid", path: "a.jpg", caption: overrides.caption ?? "Elija tippt auf sein Bild." }],
      },
    },
  };
}

describe("feature tone rules", () => {
  it("passes clean copy", () => {
    expect(() => assertFeaturePageTone(documentWith())).not.toThrow();
    expect(collectToneViolations(featurePageToneEntries(documentWith()))).toEqual([]);
  });

  it("names the place and the word for a caption", () => {
    expect(() => assertFeaturePageTone(documentWith({ caption: "Eine ganzheitliche Lösung." }))).toThrow(
      /feature-page-tone-violation:de · hub-kid\/a\.jpg:ganzheitlich/,
    );
  });

  it("also guards section labels and hero copy", () => {
    expect(() => assertFeaturePageTone(documentWith({ eyebrow: "Our platform" }))).toThrow(/tone-violation/);
    expect(() => assertFeaturePageTone(documentWith({ hero: "AI-powered Alltag" }))).toThrow(/tone-violation/);
  });

  it("ignores empty texts", () => {
    expect(findToneViolation("", "de · hero")).toBeNull();
    expect(findToneViolation(null, "de · hero")).toBeNull();
  });

  it("keeps the shipped catalog clean", () => {
    const entries = FEATURE_CATALOG.flatMap((entry) =>
      (["de", "en"] as const).flatMap((locale) => [
        [`${locale} · ${entry.slug}`, entry[locale].headline] as [string, string],
        [`${locale} · ${entry.slug}`, entry[locale].subheadline] as [string, string],
        [`${locale} · ${entry.slug}`, entry[locale].body] as [string, string],
      ]),
    );
    expect(collectToneViolations(entries)).toEqual([]);
  });

  it("frames studies as context without outcome claims", () => {
    expect(STUDY_CONTEXT_TONE).toEqual({
      de: "Die Forschung dahinter",
      en: "The research behind it",
    });
    expect(findStudyContextViolation(STUDY_CONTEXT_TONE.de)).toBeNull();
    expect(findStudyContextViolation("Wissenschaftlich bewiesen")).toEqual({
      where: "study-context",
      word: "wissenschaftlich bewiesen",
    });
  });
});
