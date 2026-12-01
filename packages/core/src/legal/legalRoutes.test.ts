import { describe, expect, it } from "vitest";

import {
  LEGAL_PAGE_SLUGS,
  isLegalPageSlug,
  legalCanonicalUrl,
  legalPath,
  legalSitemapPaths,
  legalSlugForPath,
} from "./legalRoutes";

describe("legalRoutes", () => {
  it("maps slugs to top-level paths", () => {
    expect(legalPath("impressum")).toBe("/impressum");
    expect(legalPath("kontakt")).toBe("/kontakt");
  });

  it("recognises legal slugs and rejects others", () => {
    expect(isLegalPageSlug("datenschutz")).toBe(true);
    expect(isLegalPageSlug("founders-letter")).toBe(false);
  });

  it("reverses a pathname, tolerating trailing slash and case", () => {
    expect(legalSlugForPath("/agb")).toBe("agb");
    expect(legalSlugForPath("/Widerruf/")).toBe("widerruf");
    expect(legalSlugForPath("/science")).toBeNull();
  });

  it("builds self-canonical URLs per locale", () => {
    expect(legalCanonicalUrl("impressum", "de", "https://elija.life")).toBe(
      "https://elija.life/impressum",
    );
    expect(legalCanonicalUrl("impressum", "en", "https://elija.life/")).toBe(
      "https://elija.life/impressum?lang=en",
    );
  });

  it("lists both languages per page in the sitemap", () => {
    const paths = legalSitemapPaths();
    expect(paths).toHaveLength(LEGAL_PAGE_SLUGS.length * 2);
    expect(paths).toContain("/cookies");
    expect(paths).toContain("/cookies?lang=en");
  });
});
