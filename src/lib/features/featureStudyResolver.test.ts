import { describe, expect, it } from "vitest";

import { resolveLinkedStudies } from "./featureStudyResolver";

const deStudy = {
  slug: "study-a",
  title: "Originaltitel",
  why_title: "Warum das hilft",
  journal: "Journal",
  year: 2024,
  locale: "de",
  cover_image_path: "cover/study-a.jpg",
};

describe("resolveLinkedStudies", () => {
  it("prefers the requested locale and resolves the established cover URL", () => {
    const result = resolveLinkedStudies(
      ["study-a"],
      [deStudy, { ...deStudy, title: "English title", locale: "en" }],
      "en",
      "https://elija.life",
    ).get("study-a");

    expect(result).toMatchObject({ title: "English title", contentLocale: "en" });
    expect(result?.coverUrl).toContain("https://elija.life");
    expect(result?.coverUrl).toContain("/api/public/science-image/cover/study-a.jpg");
  });

  it("falls back to German and keeps a missing cover explicit", () => {
    const result = resolveLinkedStudies(
      ["study-a"],
      [{ ...deStudy, cover_image_path: null }],
      "en",
      "https://elija.life",
    ).get("study-a");

    expect(result).toMatchObject({ title: "Originaltitel", contentLocale: "de", coverUrl: null });
  });

  it("drops missing or unpublished rows supplied by the server query", () => {
    expect(resolveLinkedStudies(["missing"], [deStudy], "de", "https://elija.life").size).toBe(0);
  });
});