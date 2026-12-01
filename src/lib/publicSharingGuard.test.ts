/**
 * Guard: every public surface must be shareable.
 *
 * A new public page or feature that ships without a usable title, description
 * or image fallback chain silently produces a naked link in WhatsApp and a
 * blank snippet in Google. This test fails the build instead.
 */
import { describe, expect, it } from "vitest";

import { PUBLIC_CMS_PAGE_SLUGS } from "@elija-os/core/legal/infoPages";
import { FEATURE_CATALOG } from "@elija-os/core/features/featureCatalog";

import { homeSeo, publicPageSeo, scienceSeo } from "./publicSeo";
import { resolvePageMetadata } from "./publicMetadata";

const LOCALES = ["de", "en"] as const;
const FALLBACK_IMAGE = "https://elija.life/api/public/cms-image/gallery/child.webp";

describe("public sharing guard", () => {
  it("gives every CMS-backed public page a title, a description and a share image", () => {
    for (const slug of PUBLIC_CMS_PAGE_SLUGS) {
      for (const locale of LOCALES) {
        const copy = publicPageSeo(slug, locale);
        expect(copy.title.trim().length, `${slug}/${locale} title`).toBeGreaterThan(10);
        expect(copy.description.trim().length, `${slug}/${locale} description`).toBeGreaterThan(40);
        expect(copy.description.length, `${slug}/${locale} description length`).toBeLessThanOrEqual(200);

        // Worst case: the CMS row carries no hero copy and no own picture. The
        // static copy and the shared gallery fallback must still fill the head.
        const resolved = resolvePageMetadata({
          locale,
          path: `/${slug}`,
          fallbackTitle: copy.title,
          fallbackDescription: copy.description,
          image: FALLBACK_IMAGE,
          preferGalleryImage: true,
          page: {
            title: "", heroHeadline: null, heroSubheadline: null, seoTitle: null, seoDescription: null,
            ogImagePublicUrl: null, heroImagePublicUrl: null, blocks: [], gallery: [],
          },
        });
        expect(resolved.title).toBe(copy.title);
        expect(resolved.description.length).toBeGreaterThan(40);
        expect(resolved.description.length).toBeLessThanOrEqual(160);
        expect(resolved.image).toBe(FALLBACK_IMAGE);
        expect(resolved.canonical).toBe(
          locale === "en" ? `https://elija.life/${slug}?lang=en` : `https://elija.life/${slug}`,
        );
      }
    }
  });

  it("gives the home page and the Science Hub copy in both languages", () => {
    for (const locale of LOCALES) {
      for (const copy of [homeSeo(locale), scienceSeo(locale)]) {
        expect(copy.title.trim().length).toBeGreaterThan(10);
        expect(copy.description.trim().length).toBeGreaterThan(40);
      }
    }
  });

  it("gives every catalog feature a shareable German and English preview", () => {
    for (const entry of FEATURE_CATALOG) {
      for (const locale of LOCALES) {
        const copy = entry[locale];
        expect(copy?.headline?.trim(), `${entry.slug}/${locale} headline`).toBeTruthy();
        expect(copy?.subheadline?.trim(), `${entry.slug}/${locale} subheadline`).toBeTruthy();

        // Featureless rows must still inherit the shared gallery fallback.
        const resolved = resolvePageMetadata({
          locale,
          path: `/features/${entry.slug}`,
          fallbackTitle: copy.headline,
          fallbackDescription: copy.subheadline,
          image: FALLBACK_IMAGE,
        });
        expect(resolved.title).toBe(copy.headline);
        expect(resolved.image).toBe(FALLBACK_IMAGE);
      }
    }
  });
});
