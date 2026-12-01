import { describe, expect, it } from "vitest";
import { localeFallbackChain, needsTranslation, resolveLocalized, sourceHash } from "./localizedContent";

const en = { locale: "en", text: "Wash hands", sourceHash: sourceHash("Hände waschen"), status: "auto" as const };

describe("localizedContent", () => {
  it("shows the requested translation", () => {
    expect(resolveLocalized({ source: "Hände waschen", sourceLocale: "de", locale: "en", translations: [en] }).text).toBe("Wash hands");
  });
  it("falls back to the German source when English is missing", () => {
    const r = resolveLocalized({ source: "Hände waschen", sourceLocale: "de", locale: "en", translations: [] });
    expect(r.text).toBe("Hände waschen");
    expect(r.isFallback).toBe(true);
  });
  it("uses English before the source for a third language", () => {
    expect(localeFallbackChain("fr", "de")).toEqual(["fr", "en", "de"]);
    expect(resolveLocalized({ source: "Hände waschen", sourceLocale: "de", locale: "fr", translations: [en] }).text).toBe("Wash hands");
  });
  it("never overwrites a manual correction", () => {
    expect(needsTranslation({ ...en, status: "manual" }, "Hände gründlich waschen")).toBe(false);
  });
  it("retranslates after the source changed", () => {
    expect(needsTranslation(en, "Hände gründlich waschen")).toBe(true);
    expect(needsTranslation(en, "Hände waschen")).toBe(false);
  });
});

import { buildTranslationIndex, localizeText } from "./localizedContent";

describe("localizeText", () => {
  const row = (o: Partial<Parameters<typeof buildTranslationIndex>[0][number]>) => ({
    entity_type: "activity_concept", entity_id: "wash", field: "label", locale: "en",
    text: "Wash hands", source_hash: sourceHash("Hände waschen"), status: "auto", family_id: null, ...o,
  });
  it("keeps German exactly as today", () => {
    const index = buildTranslationIndex([row({})]);
    expect(localizeText({ index, entityType: "activity_concept", entityId: "wash", field: "label", source: "Hände waschen", locale: "de" })).toBe("Hände waschen");
  });
  it("translates for English", () => {
    const index = buildTranslationIndex([row({})]);
    expect(localizeText({ index, entityType: "activity_concept", entityId: "wash", field: "label", source: "Hände waschen", locale: "en" })).toBe("Wash hands");
  });
  it("family wording wins over the shared one", () => {
    const index = buildTranslationIndex([row({}), row({ family_id: "f1", text: "Handwashing" })]);
    expect(localizeText({ index, entityType: "activity_concept", entityId: "wash", field: "label", source: "Hände waschen", locale: "en" })).toBe("Handwashing");
  });
  it("an older history name never borrows the newer translation", () => {
    const index = buildTranslationIndex([row({ source_hash: sourceHash("Hände gründlich waschen"), text: "Wash hands thoroughly" })]);
    expect(localizeText({ index, entityType: "activity_concept", entityId: "wash", field: "label", source: "Hände waschen", locale: "en" })).toBe("Hände waschen");
  });
});
