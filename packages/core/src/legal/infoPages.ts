/**
 * infoPages — the two public *info* pages (`/faq`, `/about`).
 *
 * They behave exactly like the legal package (CMS-backed, real top-level URL,
 * drawer-openable) but they are NOT legal text: they are sales/manifesto copy.
 * Keeping them in their own list means nothing that iterates "legal pages"
 * accidentally treats the manifesto as a statutory document.
 */
import { LEGAL_PAGE_SLUGS, type LegalPageSlug } from "./legalRoutes";

export const INFO_PAGE_SLUGS = ["faq", "about"] as const;

export type InfoPageSlug = (typeof INFO_PAGE_SLUGS)[number];

/** Every CMS-backed public page that owns a top-level route. */
export type PublicCmsPageSlug = LegalPageSlug | InfoPageSlug;

export const PUBLIC_CMS_PAGE_SLUGS: readonly PublicCmsPageSlug[] = [
  ...LEGAL_PAGE_SLUGS,
  ...INFO_PAGE_SLUGS,
];

export function isInfoPageSlug(slug: string): slug is InfoPageSlug {
  return (INFO_PAGE_SLUGS as readonly string[]).includes(slug);
}

export function isPublicCmsPageSlug(slug: string): slug is PublicCmsPageSlug {
  return (PUBLIC_CMS_PAGE_SLUGS as readonly string[]).includes(slug);
}

/** Top-level path — same flat scheme as the legal pages. */
export function publicCmsPath(slug: PublicCmsPageSlug): string {
  return `/${slug}`;
}

/** German is the bare path (x-default); English carries `?lang=en`. */
export function publicCmsCanonicalUrl(
  slug: PublicCmsPageSlug,
  locale: "de" | "en",
  site: string,
): string {
  const base = `${site.replace(/\/+$/, "")}${publicCmsPath(slug)}`;
  return locale === "en" ? `${base}?lang=en` : base;
}

/** Info-page URLs for the sitemap, both languages. */
export function infoSitemapPaths(): string[] {
  return INFO_PAGE_SLUGS.flatMap((slug) => [publicCmsPath(slug), `${publicCmsPath(slug)}?lang=en`]);
}
