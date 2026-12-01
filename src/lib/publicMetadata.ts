import type { CmsGalleryEntry, CmsLocale, CmsPagePayload } from "@/lib/cms.types";
import { localeAlternateLinks } from "@/lib/i18n/localeHint";

export const PUBLIC_SITE = "https://elija.life";

/** Keep crawler image URLs absolute even when CMS assembly runs on localhost. */
export function publicImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.startsWith("/")) return `${PUBLIC_SITE}${value}`;
  try {
    const url = new URL(value);
    if (url.pathname.startsWith("/api/public/cms-image/")) return `${PUBLIC_SITE}${url.pathname}`;
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export type PublicMetadataInput = {
  locale: CmsLocale;
  path: string;
  fallbackTitle: string;
  fallbackDescription: string;
  page?: PublicMetadataPage | null;
  image?: string | null;
  preferGalleryImage?: boolean;
  type?: "website" | "article";
};

export type PublicMetadataPage = Pick<
  CmsPagePayload,
  "title" | "heroHeadline" | "heroSubheadline" | "seoTitle" | "seoDescription" | "ogImagePublicUrl" | "heroImagePublicUrl" | "blocks" | "gallery"
>;

const clean = (value: string | null | undefined) =>
  (value ?? "").replace(/[#*_>`[\]]/g, "").replace(/\s+/g, " ").trim();

export function contentFingerprint(parts: Array<string | null | undefined>): string {
  let hash = 2166136261;
  for (const char of parts.map(clean).join("\u001f")) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function pageContentFingerprint(page: {
  title?: string | null;
  heroHeadline?: string | null;
  heroSubheadline?: string | null;
  blocks?: Array<{ eyebrow?: string | null; label?: string | null; contentMd?: string | null }>;
}): string {
  return contentFingerprint([
    page.title,
    page.heroHeadline,
    page.heroSubheadline,
    ...(page.blocks ?? []).flatMap((block) => [block.eyebrow, block.label, block.contentMd]),
  ]);
}

export function featureContentFingerprint(feature: {
  headline?: string | null;
  subheadline?: string | null;
  bodyMd?: string | null;
}): string {
  return contentFingerprint([feature.headline, feature.subheadline, feature.bodyMd]);
}

export function firstGalleryImage(page: Pick<CmsPagePayload, "gallery"> | null | undefined): string | null {
  const image = page?.gallery.find(
    (entry): entry is Extract<CmsGalleryEntry, { kind: "image" }> => entry.kind === "image",
  );
  return image?.publicUrl ?? null;
}

export function resolvePageMetadata(input: PublicMetadataInput) {
  const page = input.page;
  const automaticTitle = clean(page?.heroHeadline ?? page?.title) || input.fallbackTitle;
  const automaticDescription =
    clean(page?.heroSubheadline) ||
    clean(page?.blocks.find((block) => block.contentMd)?.contentMd).slice(0, 160) ||
    input.fallbackDescription;
  const title = clean(page?.seoTitle) || automaticTitle;
  const description = (clean(page?.seoDescription) || automaticDescription).slice(0, 160);
  // Explicit social image wins. Public routes supply their semantically best
  // visible feature/gallery image next, then the page hero. Legal routes opt
  // into the Founder's-Letter gallery before their own hero.
  const image = publicImageUrl(page?.ogImagePublicUrl ?? (input.preferGalleryImage
    ? input.image ?? firstGalleryImage(page) ?? page?.heroImagePublicUrl
    : input.image ?? firstGalleryImage(page) ?? page?.heroImagePublicUrl));
  const base = `${PUBLIC_SITE}${input.path}`;
  const canonical = input.locale === "en" ? `${base}?lang=en` : base;
  return { title, description, image, canonical, automaticTitle, automaticDescription };
}

export function publicHead(input: PublicMetadataInput) {
  const resolved = resolvePageMetadata(input);
  const imageMeta = resolved.image && /^https:\/\//.test(resolved.image)
    ? [
        { property: "og:image", content: resolved.image },
        { name: "twitter:image", content: resolved.image },
      ]
    : [];
  return {
    meta: [
      { title: resolved.title },
      { name: "description", content: resolved.description },
      { property: "og:title", content: resolved.title },
      { property: "og:description", content: resolved.description },
      { property: "og:type", content: input.type ?? "website" },
      { property: "og:url", content: resolved.canonical },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: resolved.title },
      { name: "twitter:description", content: resolved.description },
      ...imageMeta,
    ],
    links: [
      { rel: "canonical", href: resolved.canonical },
      ...localeAlternateLinks(`${PUBLIC_SITE}${input.path}`),
    ],
  };
}