/**
 * legalRoutes — pure slug ↔ URL mapping for the legal package.
 *
 * The legal pages live in the CMS under a slug (`impressum`, `datenschutz`, …)
 * and are served BOTH as a drawer (no URL) and as a real top-level page
 * (`/impressum`). This module is the single source of truth for that mapping so
 * the routes, the 301 from the old `/p/<slug>` URLs and the sitemap can never
 * drift apart.
 */

export const LEGAL_PAGE_SLUGS = [
  "kontakt",
  "impressum",
  "datenschutz",
  "agb",
  "widerruf",
  "cookies",
  "barrierefreiheit",
] as const;

export type LegalPageSlug = (typeof LEGAL_PAGE_SLUGS)[number];

export function isLegalPageSlug(slug: string): slug is LegalPageSlug {
  return (LEGAL_PAGE_SLUGS as readonly string[]).includes(slug);
}

/** Top-level path for a legal slug — the URL you hand to Stripe. */
export function legalPath(slug: LegalPageSlug): string {
  return `/${slug}`;
}

/** Reverse lookup for a pathname (with or without a trailing slash). */
export function legalSlugForPath(pathname: string): LegalPageSlug | null {
  const trimmed = pathname.replace(/\/+$/, "").toLowerCase();
  const candidate = trimmed.startsWith("/") ? trimmed.slice(1) : trimmed;
  return isLegalPageSlug(candidate) ? candidate : null;
}

/**
 * Self-canonical URL. German is the bare path (launch market / x-default),
 * English carries `?lang=en` — the same scheme the Science Hub uses.
 */
export function legalCanonicalUrl(
  slug: LegalPageSlug,
  locale: "de" | "en",
  site: string,
): string {
  const base = `${site.replace(/\/+$/, "")}${legalPath(slug)}`;
  return locale === "en" ? `${base}?lang=en` : base;
}

/** Every legal URL that belongs in the sitemap, both languages. */
export function legalSitemapPaths(): string[] {
  return LEGAL_PAGE_SLUGS.flatMap((slug) => [legalPath(slug), `${legalPath(slug)}?lang=en`]);
}
