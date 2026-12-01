import { describe, expect, it } from "vitest";
import { fallbackFeatureSections } from "./featureFallback";
import { MAIN_FEATURE_SLUGS } from "./featureCatalog";

describe("fallbackFeatureSections", () => {
  for (const locale of ["de", "en"] as const) {
    it(`contains exactly the 23 main features (${locale})`, () => {
      const slugs = fallbackFeatureSections(locale).flatMap((s) => s.features.map((f) => f.featureSlug));
      expect(slugs).toHaveLength(23);
      expect(slugs).toContain("sequenz-intelligenz");
      expect(new Set(slugs)).toEqual(new Set(MAIN_FEATURE_SLUGS));
      expect(slugs).not.toContain("live-navi");
      expect(slugs).not.toContain("service-postfach-alle-mails");
    });
  }
});
