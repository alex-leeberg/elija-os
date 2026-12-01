import { describe, expect, it } from "vitest";
import { matchesBilingual, replyLanguageInstruction, resolveKidLocale, translationCoverage } from "./contentLocale";
import { sourceHash } from "./localizedContent";

describe("resolveKidLocale", () => {
  it("defaults to the parent language", () => expect(resolveKidLocale(null, "en")).toBe("en"));
  it("own kid setting wins", () => expect(resolveKidLocale("de", "en")).toBe("de"));
  it("falls back to German for unknown", () => expect(resolveKidLocale("fr", "xx")).toBe("de"));
});

describe("replyLanguageInstruction", () => {
  it("English reader gets English replies", () => expect(replyLanguageInstruction("en-GB")).toMatch(/English/));
  it("German otherwise", () => expect(replyLanguageInstruction(null)).toMatch(/Deutsch/));
});

describe("matchesBilingual", () => {
  it("finds a German activity by its English name", () => expect(matchesBilingual("brush", "Zähne putzen", ["Brush teeth"])).toBe(true));
  it("finds by German without umlaut", () => expect(matchesBilingual("zahne", "Zähne putzen")).toBe(true));
  it("no match", () => expect(matchesBilingual("swim", "Zähne putzen", ["Brush teeth"])).toBe(false));
});

describe("translationCoverage", () => {
  it("counts translated, stale and missing", () => {
    const ok = { locale: "en", text: "Eat", sourceHash: sourceHash("Essen"), status: "auto" as const };
    const old = { locale: "en", text: "Old", sourceHash: sourceHash("Alt"), status: "auto" as const };
    expect(
      translationCoverage([
        { source: "Essen", translation: ok },
        { source: "Neu", translation: old },
        { source: "Fehlt" },
        { source: "  " },
      ]),
    ).toEqual({ total: 3, translated: 1, stale: 1, missing: 1, manual: 0 });
  });
});
