import { describe, expect, it } from "vitest";
import {
  FeaturePageDocumentSchema,
  computeFeaturePageContentVersion,
  diffFeaturePageDocument,
  sameFeaturePageStructure,
  type FeaturePageDocument,
} from "./featurePageDocument";

const doc: FeaturePageDocument = {
  schemaVersion: 1,
  contentVersion: "v1",
  locales: Object.fromEntries((["de", "en"] as const).map((locale) => [locale, {
    hero: { headline: "One planner", subheadline: "One listener" },
    sections: [{ slotKey: "top", eyebrow: "Features", headline: "Speak", bodyMd: "" }],
    features: [{ slug: "talker", headline: "Talk", subheadline: "Now", bodyMd: "Body.", imagePath: "features/talker.webp", studySlugs: ["visual-structure"] }],
    media: [{ pageSlug: "hub-kid", path: "gallery/a.webp", caption: "A caption." }],
    hubIntros: [{ hubSlug: "hub-kid", previewLine: "This is his screen.", bodyMd: "He taps. The day answers." }],
  }])) as FeaturePageDocument["locales"],
};

describe("FeaturePageDocument", () => {
  it("accepts a complete bilingual document", () => expect(FeaturePageDocumentSchema.parse(doc)).toEqual(doc));
  it("rejects unknown fields", () => expect(FeaturePageDocumentSchema.safeParse({ ...doc, extra: true }).success).toBe(false));
  it("requires the immutable image and study references", () => {
    const withoutRefs = structuredClone(doc) as unknown as { locales: { de: { features: Array<Record<string, unknown>> } } };
    delete withoutRefs.locales.de.features[0]!.imagePath;
    expect(FeaturePageDocumentSchema.safeParse(withoutRefs).success).toBe(false);
  });
  it("accepts a photo that has no caption yet", () => {
    const next = structuredClone(doc);
    next.locales.de.media[0]!.caption = "";
    expect(FeaturePageDocumentSchema.safeParse(next).success).toBe(true);
  });
  it("detects immutable structure changes", () => expect(sameFeaturePageStructure(doc, { ...doc, locales: { ...doc.locales, en: { ...doc.locales.en, media: [] } } })).toBe(false));
  it("counts changed copy", () => {
    const next = structuredClone(doc);
    next.locales.de.sections[0]!.headline = "Changed";
    expect(diffFeaturePageDocument(doc, next)).toMatchObject({ sectionChanges: 1, totalChanges: 1 });
  });
});

describe("immutable references", () => {
  it("rejects a swapped photo", () => {
    const next = structuredClone(doc);
    next.locales.de.features[0]!.imagePath = "features/other.webp";
    expect(sameFeaturePageStructure(doc, next)).toBe(false);
  });

  it("rejects an invented or dropped study link", () => {
    const added = structuredClone(doc);
    added.locales.en.features[0]!.studySlugs = ["visual-structure", "invented"];
    expect(sameFeaturePageStructure(doc, added)).toBe(false);
    const dropped = structuredClone(doc);
    dropped.locales.en.features[0]!.studySlugs = [];
    expect(sameFeaturePageStructure(doc, dropped)).toBe(false);
  });

  it("accepts pure copy edits", () => {
    const next = structuredClone(doc);
    next.locales.de.features[0]!.bodyMd = "Rewritten body.";
    next.locales.en.media[0]!.caption = "New caption.";
    expect(sameFeaturePageStructure(doc, next)).toBe(true);
  });

  it("accepts replacing a linked photo without changing its identity", () => {
    const current = structuredClone(doc);
    current.locales.de.media[0] = {
      ...current.locales.de.media[0]!,
      mediaId: "d8b929c7-4042-4ac7-b07b-8c0d289a3192",
    };
    const next = structuredClone(current);
    next.locales.de.media[0]!.path = "gallery/replacement.webp";
    expect(sameFeaturePageStructure(current, next)).toBe(true);
  });
});

describe("computeFeaturePageContentVersion", () => {
  it("is stable for the same content and order independent", () => {
    const reordered = structuredClone(doc);
    reordered.locales.de.sections = [...reordered.locales.de.sections].reverse();
    expect(computeFeaturePageContentVersion(reordered.locales)).toBe(computeFeaturePageContentVersion(doc.locales));
  });

  it("changes when any copy changes", () => {
    for (const mutate of [
      (next: FeaturePageDocument) => { next.locales.de.hero.headline = "Other"; },
      (next: FeaturePageDocument) => { next.locales.en.sections[0]!.eyebrow = "Other"; },
      (next: FeaturePageDocument) => { next.locales.de.features[0]!.subheadline = "Other"; },
      (next: FeaturePageDocument) => { next.locales.en.media[0]!.caption = "Other."; },
    ]) {
      const next = structuredClone(doc);
      mutate(next);
      expect(computeFeaturePageContentVersion(next.locales)).not.toBe(computeFeaturePageContentVersion(doc.locales));
    }
  });
});
