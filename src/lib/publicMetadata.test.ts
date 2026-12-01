import { describe, expect, it } from "vitest";
import { contentFingerprint, featureContentFingerprint, firstGalleryImage, pageContentFingerprint, publicImageUrl, resolvePageMetadata } from "./publicMetadata";

describe("public metadata", () => {
  it("prefers editorial copy and image", () => {
    const page = {
      title: "Page", heroHeadline: "Visible", heroSubheadline: "Visible text",
      seoTitle: "Editorial", seoDescription: "Editorial text", ogImagePublicUrl: "https://elija.life/og.webp",
      heroImagePublicUrl: "https://elija.life/hero.webp", blocks: [], gallery: [],
    } as any;
    expect(resolvePageMetadata({ locale: "de", path: "/about", fallbackTitle: "F", fallbackDescription: "D", page }))
      .toMatchObject({ title: "Editorial", description: "Editorial text", image: "https://elija.life/og.webp" });
  });

  it("uses visible copy and the supplied fallback", () => {
    const page = { title: "Page", heroHeadline: "Visible", heroSubheadline: "Visible text", seoTitle: null,
      seoDescription: null, ogImagePublicUrl: null, heroImagePublicUrl: null, blocks: [], gallery: [] } as any;
    expect(resolvePageMetadata({ locale: "en", path: "/about", fallbackTitle: "F", fallbackDescription: "D", page, image: "https://elija.life/fallback.webp" }))
      .toMatchObject({ title: "Visible", description: "Visible text", image: "https://elija.life/fallback.webp", canonical: "https://elija.life/about?lang=en" });
  });

  it("never treats non-image gallery items as fallback", () => {
    expect(firstGalleryImage({ gallery: [{ kind: "feature" }, { kind: "image", publicUrl: "https://elija.life/child.webp" }] } as any))
      .toBe("https://elija.life/child.webp");
  });

  it("lets legal pages prefer their first gallery photo over a hero", () => {
    const page = { title: "Legal", seoTitle: null, seoDescription: null, ogImagePublicUrl: null,
      heroImagePublicUrl: "https://elija.life/hero.webp", blocks: [],
      gallery: [{ kind: "image", publicUrl: "https://elija.life/child.webp" }] } as any;
    expect(resolvePageMetadata({ locale: "de", path: "/datenschutz", fallbackTitle: "Legal", fallbackDescription: "Legal", page, preferGalleryImage: true }).image)
      .toBe("https://elija.life/child.webp");
  });

  it("uses a route feature image before the page hero", () => {
    const page = { title: "Features", seoTitle: null, seoDescription: null, ogImagePublicUrl: null,
      heroImagePublicUrl: "https://elija.life/hero.webp", blocks: [], gallery: [] } as any;
    expect(resolvePageMetadata({ locale: "de", path: "/features", fallbackTitle: "F", fallbackDescription: "D", page, image: "https://elija.life/feature.webp" }).image)
      .toBe("https://elija.life/feature.webp");
  });

  it("fingerprints normalized visible content deterministically", () => {
    expect(contentFingerprint(["Hello  world", "Copy"])).toBe(contentFingerprint(["Hello world", "Copy"]));
  });

  it("turns local CMS passthrough URLs into stable production crawler URLs", () => {
    expect(publicImageUrl("http://localhost:8080/api/public/cms-image/gallery/child.webp"))
      .toBe("https://elija.life/api/public/cms-image/gallery/child.webp");
  });

  it("marks page block and feature body changes in shared fingerprints", () => {
    expect(pageContentFingerprint({ title: "A", blocks: [{ contentMd: "one" }] }))
      .not.toBe(pageContentFingerprint({ title: "A", blocks: [{ contentMd: "two" }] }));
    expect(featureContentFingerprint({ headline: "A", subheadline: "B", bodyMd: "C" }))
      .toBe(contentFingerprint(["A", "B", "C"]));
  });
});