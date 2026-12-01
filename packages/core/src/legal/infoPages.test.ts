import { describe, expect, it } from "vitest";

import {
  INFO_PAGE_SLUGS,
  PUBLIC_CMS_PAGE_SLUGS,
  infoSitemapPaths,
  isInfoPageSlug,
  isPublicCmsPageSlug,
  publicCmsCanonicalUrl,
  publicCmsPath,
} from "./infoPages";

describe("infoPages", () => {
  it("owns exactly faq and about", () => {
    expect([...INFO_PAGE_SLUGS]).toEqual(["faq", "about"]);
  });

  it("recognises its own slugs and rejects legal ones", () => {
    expect(isInfoPageSlug("faq")).toBe(true);
    expect(isInfoPageSlug("impressum")).toBe(false);
  });

  it("treats legal and info slugs as public CMS pages", () => {
    expect(isPublicCmsPageSlug("impressum")).toBe(true);
    expect(isPublicCmsPageSlug("about")).toBe(true);
    expect(isPublicCmsPageSlug("nope")).toBe(false);
    expect(PUBLIC_CMS_PAGE_SLUGS.length).toBeGreaterThan(INFO_PAGE_SLUGS.length);
  });

  it("maps to flat top-level paths", () => {
    expect(publicCmsPath("faq")).toBe("/faq");
    expect(publicCmsPath("about")).toBe("/about");
  });

  it("keeps German bare and English on ?lang=en", () => {
    expect(publicCmsCanonicalUrl("faq", "de", "https://elija.life/")).toBe("https://elija.life/faq");
    expect(publicCmsCanonicalUrl("faq", "en", "https://elija.life")).toBe(
      "https://elija.life/faq?lang=en",
    );
  });

  it("lists both languages in the sitemap", () => {
    expect(infoSitemapPaths()).toEqual(["/faq", "/faq?lang=en", "/about", "/about?lang=en"]);
  });
});
