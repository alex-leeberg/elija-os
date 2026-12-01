import { z } from "zod";

export const FEATURE_PAGE_DOCUMENT_VERSION = 1 as const;

const LocaleSchema = z.enum(["de", "en"]);
const SectionSchema = z.object({
  slotKey: z.string().min(1).max(120),
  eyebrow: z.string().min(1).max(80),
  headline: z.string().min(1).max(120),
  bodyMd: z.string().max(120_000),
}).strict();
/**
 * A feature card. `imagePath` and `studySlugs` travel with the copy so an
 * external reviewer can see which photo and which studies a card is paired
 * with — but they are immutable: the structure guard rejects any change and the
 * database function never writes them.
 */
const FeatureSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  headline: z.string().min(1).max(120),
  subheadline: z.string().max(300),
  bodyMd: z.string().max(4_000),
  imagePath: z.string().max(300).nullable(),
  studySlugs: z.array(z.string().max(120)).max(20),
}).strict();

const MediaSchema = z.object({
  pageSlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  mediaId: z.string().uuid().optional(),
  path: z.string().min(1).max(300),
  // A photo may legitimately have no caption yet — an empty string must be
  // exportable and fillable, otherwise one new photo blocks the whole export.
  caption: z.string().max(140),
}).strict();
/**
 * One Founder's-Hub intro: the personal lines that introduce a screen inside
 * the demo. `hubSlug` is the identity (immutable); the two texts are what the
 * founder may rewrite.
 */
const HubIntroSchema = z.object({
  hubSlug: z.string().regex(/^hub-[a-z0-9]+(?:-[a-z0-9]+)*$/),
  previewLine: z.string().min(1).max(200),
  bodyMd: z.string().min(1).max(1_200),
}).strict();

const LocaleDocumentSchema = z.object({
  hero: z.object({ headline: z.string().min(1).max(300), subheadline: z.string().min(1).max(600) }).strict(),
  sections: z.array(SectionSchema).min(1).max(40),
  features: z.array(FeatureSchema).min(1).max(120),
  media: z.array(MediaSchema).max(60),
  // Older exported files predate the hub intros, so a missing list stays
  // readable instead of failing the import outright.
  hubIntros: z.array(HubIntroSchema).max(40).default([]),
}).strict();

export const FeaturePageDocumentSchema = z.object({
  schemaVersion: z.literal(FEATURE_PAGE_DOCUMENT_VERSION),
  contentVersion: z.string().min(1).max(80),
  locales: z.object({ de: LocaleDocumentSchema, en: LocaleDocumentSchema }).strict(),
}).strict();

export type FeaturePageDocument = z.infer<typeof FeaturePageDocumentSchema>;

export type FeaturePageDiff = {
  heroChanges: number;
  sectionChanges: number;
  featureChanges: number;
  captionChanges: number;
  introChanges: number;
  totalChanges: number;
};

export function diffFeaturePageDocument(current: FeaturePageDocument, incoming: FeaturePageDocument): FeaturePageDiff {
  let heroChanges = 0;
  let sectionChanges = 0;
  let featureChanges = 0;
  let captionChanges = 0;
  let introChanges = 0;
  for (const locale of ["de", "en"] as const) {
    if (JSON.stringify(current.locales[locale].hero) !== JSON.stringify(incoming.locales[locale].hero)) heroChanges += 1;
    const currentSections = new Map(current.locales[locale].sections.map((row) => [row.slotKey, row]));
    for (const row of incoming.locales[locale].sections) {
      if (JSON.stringify(currentSections.get(row.slotKey)) !== JSON.stringify(row)) sectionChanges += 1;
    }
    const currentFeatures = new Map(current.locales[locale].features.map((row) => [row.slug, row]));
    for (const row of incoming.locales[locale].features) {
      if (JSON.stringify(currentFeatures.get(row.slug)) !== JSON.stringify(row)) featureChanges += 1;
    }
    const mediaKey = (row: { pageSlug: string; path: string; mediaId?: string }) =>
      `${row.pageSlug}:${row.mediaId ?? row.path}`;
    const currentMedia = new Map(current.locales[locale].media.map((row) => [mediaKey(row), row]));
    for (const row of incoming.locales[locale].media) {
      if (currentMedia.get(mediaKey(row))?.caption !== row.caption) captionChanges += 1;
    }
    const currentIntros = new Map((current.locales[locale].hubIntros ?? []).map((row) => [row.hubSlug, row]));
    for (const row of (incoming.locales[locale].hubIntros ?? [])) {
      if (JSON.stringify(currentIntros.get(row.hubSlug)) !== JSON.stringify(row)) introChanges += 1;
    }
  }
  return {
    heroChanges,
    sectionChanges,
    featureChanges,
    captionChanges,
    introChanges,
    totalChanges: heroChanges + sectionChanges + featureChanges + captionChanges + introChanges,
  };
}

/**
 * Structure and immutable references must match exactly. Slot keys, feature
 * slugs and media paths identify what may be rewritten; a card's image and
 * studies are part of the identity, so an invented or dropped reference makes
 * the whole import invalid instead of silently changing a link.
 */
export function sameFeaturePageStructure(current: FeaturePageDocument, incoming: FeaturePageDocument): boolean {
  const featureKey = (row: { slug: string; imagePath: string | null; studySlugs: string[] }) =>
    `${row.slug}|${row.imagePath ?? ""}|${[...row.studySlugs].sort().join(",")}`;
  const join = (values: string[]) => [...values].sort().join("|");
  for (const locale of ["de", "en"] as const) {
    const a = current.locales[locale];
    const b = incoming.locales[locale];
    if (join(a.sections.map((row) => row.slotKey)) !== join(b.sections.map((row) => row.slotKey))) return false;
    if (join(a.features.map(featureKey)) !== join(b.features.map(featureKey))) return false;
    const mediaKey = (row: { pageSlug: string; path: string; mediaId?: string }) => `${row.pageSlug}:${row.mediaId ?? row.path}`;
    if (join(a.media.map(mediaKey)) !== join(b.media.map(mediaKey))) return false;
    // A screen may not appear or disappear through a copy import.
    if (join((a.hubIntros ?? []).map((row) => row.hubSlug)) !== join((b.hubIntros ?? []).map((row) => row.hubSlug))) return false;
  }
  return true;
}

/**
 * Stable fingerprint of everything the import may rewrite. The export carries
 * it, the preview validates against it and the import refuses a document whose
 * fingerprint no longer matches the stored state — so two founders editing in
 * parallel can never silently overwrite each other.
 */
export function computeFeaturePageContentVersion(locales: FeaturePageDocument["locales"]): string {
  const canonical = JSON.stringify(
    (["de", "en"] as const).map((locale) => {
      const doc = locales[locale];
      return [
        doc.hero.headline,
        doc.hero.subheadline,
        [...doc.sections].sort((x, y) => x.slotKey.localeCompare(y.slotKey)).map((row) => [row.slotKey, row.eyebrow, row.headline, row.bodyMd]),
        [...doc.features].sort((x, y) => x.slug.localeCompare(y.slug)).map((row) => [row.slug, row.headline, row.subheadline, row.bodyMd, row.imagePath ?? "", [...row.studySlugs].sort()]),
        [...doc.media].sort((x, y) => `${x.pageSlug}:${x.mediaId ?? x.path}`.localeCompare(`${y.pageSlug}:${y.mediaId ?? y.path}`)).map((row) => [row.pageSlug, row.mediaId ?? "", row.path, row.caption]),
        [...(doc.hubIntros ?? [])].sort((x, y) => x.hubSlug.localeCompare(y.hubSlug)).map((row) => [row.hubSlug, row.previewLine, row.bodyMd]),
      ];
    }),
  );
  // FNV-1a — deterministic, dependency free, only ever compared for equality.
  let hash = 0x811c9dc5;
  for (let index = 0; index < canonical.length; index += 1) {
    hash ^= canonical.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `v1-${hash.toString(16).padStart(8, "0")}-${canonical.length.toString(36)}`;
}

