/**
 * features.server.ts — server-only access to the curated feature catalog.
 *
 * Reads are public: `cms_features` exposes only published, non-deleted rows to
 * `anon`, so the visitor-facing list uses the publishable-key client and never
 * `supabaseAdmin`. Writes are founder-only, verified through
 * `getVerifiedAdminFamily(...).isFounder`.
 *
 * Optional photos live in the same private `cms` bucket as page media, so URL
 * resolution is reused from `cms.server` instead of reimplemented here.
 */

import { createClient } from "@supabase/supabase-js";
import { getRequestUrl } from "@tanstack/react-start/server";

import {
  cleanFeatureBody,
  cleanFeatureLine,
  coerceFeatureColor,
  coerceFeatureIcon,
  isFeatureSlug,
  MAX_FEATURE_HEADLINE,
  MAX_FEATURE_SUBHEADLINE,
  normalizeFeatureStudies,
  sortFeatures,
  type FeatureEntry,
  type FeatureLocale,
} from "@elija-os/core/features/featureItems";
import { featureCatalogRows } from "@elija-os/core/features/featureCatalog";
import { coerceFeatureTier, groupChangelog, isReleaseVersion, latestReleaseVersion, type FeatureTier } from "@elija-os/core/features/featureTier";
import type { ChangelogRelease } from "@/lib/cms.types";
import { featureContentFingerprint } from "@/lib/publicMetadata";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { assertSandboxAllowed } from "./demoSandbox.server";

import { safeCmsMediaPath } from "@elija-os/core/images/storagePath";
import { DEFAULT_APP_ORIGIN, isAllowedOrigin } from "@elija-os/core/surface/appUrl";

import { CMS_BUCKET, resolveCmsMediaUrl, stableCmsMediaUrl } from "./cms.server";
import { getPublicFeatureArticleMedia } from "./cms.server";
import type { FeatureArticlePayload, CmsGalleryFeature } from "@/lib/cms.types";
import { FEATURE_HUB_ORDER } from "@elija-os/core/features/featureCatalog";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import {
  FEATURE_PAGE_DOCUMENT_VERSION,
  FeaturePageDocumentSchema,
  computeFeaturePageContentVersion,
  diffFeaturePageDocument,

  sameFeaturePageStructure,
  type FeaturePageDocument,
} from "@elija-os/core/features/featurePageDocument";
import { assertFeaturePageTone, assertHubIntroTone } from "@elija-os/core/features/featureToneRules";
import {
  driftedHubIntroSlugs,
  hubIntroCatalogRows,
} from "@elija-os/core/features/hubIntroCatalog";
import { normalizeGalleryItems } from "@elija-os/core/cms/galleryItems";
import { resolveLinkedStudies } from "@/lib/features/featureStudyResolver";

function publicReadClient() {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  return createClient(url, key, {
    auth: { persistSession: false },
    global: {
      fetch: (input: any, init: any) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

function currentOrigin(): string | null {
  try {
    return new URL(getRequestUrl()).origin;
  } catch {
    return null;
  }
}

async function mapRow(row: any, origin: string | null): Promise<FeatureEntry> {
  return {
    slug: row.slug,
    locale: (row.locale ?? "de") as FeatureLocale,
    hubSlug: row.hub_slug ?? "",
    headline: row.headline ?? "",
    subheadline: row.subheadline ?? "",
    bodyMd: row.body_md ?? "",
    icon: coerceFeatureIcon(row.icon_key),
    color: coerceFeatureColor(row.color_key),
    imagePath: row.image_path ?? null,
    imageUrl: await resolveCmsMediaUrl(row.image_path ?? null),
    imagePublicUrl: stableCmsMediaUrl(row.image_path ?? null, origin),
    seoTitle: row.seo_title ?? null,
    seoDescription: row.seo_description ?? null,
    seoContentHash: row.seo_content_hash ?? null,
    studySlugs: Array.isArray(row.study_slugs) ? row.study_slugs : [],
    sortOrder: row.sort_order ?? 0,
    topRank: row.top_rank ?? null,
    archivedAt: row.deleted_at ?? null,
    status: row.status === "draft" ? "draft" : "published",
    tier: coerceFeatureTier(row.tier),
    releaseVersion: row.release_version ?? null,
  };
}

/**
 * Public list for `/features` and the founder editor's picker.
 * Falls back to the German rows when a locale has no translation yet, so the
 * page is never half-empty right after a new feature was added.
 */
export async function listPublicFeatures(
  locale: FeatureLocale = "de",
  tier: FeatureTier = "major",
): Promise<FeatureEntry[]> {
  const client = publicReadClient();
  // Public lists show main features only; updates live in the changelog and
  // internal (founder) cards never leave the editor.
  const { data } = await (client as any)
    .from("cms_features")
    .select("*")
    .eq("status", "published")
    .eq("tier", tier)
    .is("deleted_at", null);

  const rows = (data ?? []) as any[];
  const bySlug = new Map<string, any>();
  for (const row of rows) {
    const existing = bySlug.get(row.slug);
    if (!existing || (existing.locale !== locale && row.locale === locale)) {
      bySlug.set(row.slug, row);
    }
  }

  const origin = currentOrigin();
  const mapped = await Promise.all([...bySlug.values()].map((row) => mapRow(row, origin)));
  return sortFeatures(mapped);
}

/** "Was ist neu": published releases, newest first, each with its update cards. */
export async function listPublicChangelog(locale: FeatureLocale = "de"): Promise<ChangelogRelease[]> {
  const [{ data: releases }, updates] = await Promise.all([
    (publicReadClient() as any)
      .from("app_releases")
      .select("version, released_on, title_de, title_en, summary_de, summary_en")
      .eq("status", "published"),
    listPublicFeatures(locale, "update"),
  ]);
  const rows = ((releases ?? []) as any[]).map((row) => ({
    version: String(row.version),
    releasedOn: String(row.released_on),
    title: String((locale === "en" ? row.title_en : row.title_de) || row.title_de || ""),
    summary: String((locale === "en" ? row.summary_en : row.summary_de) || row.summary_de || ""),
  }));
  return groupChangelog(rows, updates).map((release) => ({
    ...release,
    features: release.features.map((feature) => ({
      slug: feature.slug,
      headline: feature.headline,
      subheadline: feature.subheadline,
      bodyMd: feature.bodyMd,
      icon: feature.icon,
      color: feature.color,
    })),
  }));
}

/** Newest published release number, or null when none exists yet. */
export async function getCurrentAppVersion(): Promise<string | null> {
  const { data } = await (publicReadClient() as any)
    .from("app_releases")
    .select("version")
    .eq("status", "published");
  return latestReleaseVersion(((data ?? []) as any[]).map((row) => ({ version: String(row.version) })));
}

/** Founder picker: every release, drafts included. */
export async function listReleasesForAdmin(accessToken: string): Promise<string[]> {
  await requireFounder(accessToken);
  const { data } = await (supabaseAdmin as any).from("app_releases").select("version");
  return ((data ?? []) as any[])
    .map((row) => String(row.version))
    .sort((a, b) => -a.localeCompare(b, undefined, { numeric: true }));
}

export async function getPublicFeature(slug: string, locale: FeatureLocale = "de"): Promise<CmsGalleryFeature | null> {
  const article = await getPublicFeatureArticle(locale);
  return article.sections.flatMap((section) => section.features).find((feature) => feature.featureSlug === slug) ?? null;
}

function toGalleryFeature(
  entry: FeatureEntry,
  linkedStudies: CmsGalleryFeature["linkedStudies"] = [],
): CmsGalleryFeature {
  return {
    kind: "feature",
    featureSlug: entry.slug,
    hubSlug: entry.hubSlug,
    headline: entry.headline,
    subheadline: entry.subheadline,
    bodyMd: entry.bodyMd,
    icon: entry.icon,
    color: entry.color,
    imageUrl: entry.imageUrl,
    imagePublicUrl: entry.imagePublicUrl,
    seoTitle: entry.seoTitle,
    seoDescription: entry.seoDescription,
    seoContentHash: entry.seoContentHash,
    studySlugs: entry.studySlugs,
    linkedStudies,
    topRank: entry.topRank,
  };
}

export async function getPublicFeatureArticle(
  locale: FeatureLocale = "de",
): Promise<FeatureArticlePayload> {
  const [features, media, changelog] = await Promise.all([
    listPublicFeatures(locale),
    getPublicFeatureArticleMedia(locale),
    listPublicChangelog(locale).catch(() => [] as ChangelogRelease[]),
  ]);
  const studySlugs = [...new Set(features.flatMap((feature) => feature.studySlugs))];
  const studyBySlug = new Map<string, CmsGalleryFeature["linkedStudies"][number]>();
  if (studySlugs.length > 0) {
    const { data } = await (publicReadClient() as any)
      .from("science_studies")
      .select("slug, title, why_title, journal, year, locale, cover_image_path")
      .eq("status", "published")
      .in("slug", studySlugs);
    const origin = currentOrigin();
    const resolved = resolveLinkedStudies(
      studySlugs,
      (data ?? []) as any[],
      locale,
      origin && isAllowedOrigin(origin) ? origin : DEFAULT_APP_ORIGIN,
    );
    for (const [slug, study] of resolved) studyBySlug.set(slug, study);
  }
  return {
    locale,
    changelog,
    letterMedia: media.letterMedia,
    sections: FEATURE_HUB_ORDER.map((hubSlug) => ({
      hubSlug,
      features: features
        .filter((feature) => feature.hubSlug === hubSlug)
        .map((feature) =>
          toGalleryFeature(
            feature,
            feature.studySlugs.flatMap((slug) => {
              const study = studyBySlug.get(slug);
              return study ? [study] : [];
            }),
          ),
        ),
      media: media.sections.find((section) => section.hubSlug === hubSlug)?.media ?? [],
    })).filter((section) => section.features.length > 0 || section.media.length > 0),
  };
}

const FEATURE_PAGE_SOURCE_SLUGS = ["founders-letter", ...FEATURE_HUB_ORDER] as const;

/** Founder export: one strict bilingual copy document, with media references locked. */
export async function exportFeaturePageDocument(accessToken: string): Promise<FeaturePageDocument> {
  await requireFounder(accessToken);
  const [{ data: pages }, { data: blocks }, { data: features }] = await Promise.all([
    (supabaseAdmin as any).from("cms_pages").select("id, slug, locale, hero_headline, hero_subheadline, gallery_items").in("slug", ["features", ...FEATURE_PAGE_SOURCE_SLUGS]).is("deleted_at", null),
    (supabaseAdmin as any).from("cms_page_blocks").select("page_id, slot_key, eyebrow, label, content_md, sort_order").is("deleted_at", null).order("sort_order"),
    // Archived cards leave the exchange entirely: their stored wording stays
    // untouched until the founder restores the card by hand.
    (supabaseAdmin as any).from("cms_features").select("slug, locale, headline, subheadline, body_md, image_path, study_slugs, sort_order").is("deleted_at", null).order("sort_order"),
  ]);
  const pageRows = (pages ?? []) as any[];
  const featurePageByLocale = new Map(pageRows.filter((row) => row.slug === "features").map((row) => [row.locale, row]));
  const blocksByPage = new Map<string, any[]>();
  for (const block of (blocks ?? []) as any[]) {
    const list = blocksByPage.get(block.page_id) ?? [];
    list.push(block);
    blocksByPage.set(block.page_id, list);
  }
  const localeDocument = (locale: "de" | "en") => {
    const page = featurePageByLocale.get(locale);
    if (!page) throw new Error(`feature-page-locale-missing:${locale}`);
    const media = FEATURE_PAGE_SOURCE_SLUGS.flatMap((pageSlug) => {
      const own = pageRows.find((row) => row.slug === pageSlug && row.locale === locale);
      const fallback = pageRows.find((row) => row.slug === pageSlug && row.locale === "de");
      return normalizeGalleryItems((own?.gallery_items?.length ? own : fallback)?.gallery_items ?? [])
        .filter((item): item is Extract<ReturnType<typeof normalizeGalleryItems>[number], { kind: "image" }> => item.kind === "image")
        .map((item) => ({ pageSlug, ...(item.mediaId ? { mediaId: item.mediaId } : {}), path: item.path, caption: item.caption ?? "" }));
    });
    return {
      hero: { headline: page.hero_headline ?? "", subheadline: page.hero_subheadline ?? "" },
      sections: (blocksByPage.get(page.id) ?? []).filter((row) => row.slot_key).map((row) => ({
        slotKey: row.slot_key as string,
        eyebrow: (row.eyebrow ?? "") as string,
        headline: (row.label ?? "") as string,
        bodyMd: (row.content_md ?? "") as string,
      })),
      features: ((features ?? []) as any[]).filter((row) => row.locale === locale).map((row) => ({
        slug: row.slug as string,
        headline: (row.headline ?? "") as string,
        subheadline: (row.subheadline ?? "") as string,
        bodyMd: (row.body_md ?? "") as string,
        // Immutable references: exported so an external reviewer sees the photo
        // and studies a card belongs to, rejected on import if touched.
        imagePath: (row.image_path ?? null) as string | null,
        studySlugs: ((row.study_slugs ?? []) as string[]).map((slug) => String(slug)),
      })),
      media,
      // The Founder's Hub intros: one personal text per screen, the pill line
      // and the body. Screens are identified by slug and never created here.
      hubIntros: FEATURE_HUB_ORDER.flatMap((hubSlug) => {
        const page = pageRows.find((row) => row.slug === hubSlug && row.locale === locale);
        if (!page) return [];
        const block = (blocksByPage.get(page.id) ?? []).find((row) => row.slot_key === "guidance");
        const bodyMd = (block?.content_md ?? "").trim();
        const previewLine = (page.hero_subheadline ?? "").trim();
        if (!bodyMd || !previewLine) return [];
        return [{ hubSlug, previewLine, bodyMd }];
      }),
    };
  };
  const locales = { de: localeDocument("de"), en: localeDocument("en") };
  return FeaturePageDocumentSchema.parse({
    schemaVersion: FEATURE_PAGE_DOCUMENT_VERSION,
    contentVersion: computeFeaturePageContentVersion(locales as FeaturePageDocument["locales"]),
    locales,
  });
}

/**
 * The document must describe the state it was exported from. A mismatch means
 * somebody else wrote in between, so the founder re-exports instead of
 * overwriting an unseen change.
 */
function assertFreshDocument(current: FeaturePageDocument, incoming: FeaturePageDocument) {
  if (current.contentVersion !== incoming.contentVersion) throw new Error("feature-page-stale-document");
}

/** The hub intros keep their own voice rules: short, spoken, unnested. */
function assertIncomingHubIntroTone(document: FeaturePageDocument) {
  assertHubIntroTone(
    (["de", "en"] as const).flatMap((locale) =>
      document.locales[locale].hubIntros.map((row) => ({
        hubSlug: row.hubSlug,
        locale,
        previewLine: row.previewLine,
        bodyMd: row.bodyMd,
      })),
    ),
  );
}

export async function previewFeaturePageImport(accessToken: string, input: unknown) {
  const incoming = FeaturePageDocumentSchema.parse(input);
  const current = await exportFeaturePageDocument(accessToken);
  if (!sameFeaturePageStructure(current, incoming)) throw new Error("feature-page-structure-changed");
  assertFreshDocument(current, incoming);
  assertFeaturePageTone(incoming);
  assertIncomingHubIntroTone(incoming);
  return diffFeaturePageDocument(current, incoming);
}

export async function importFeaturePageDocument(accessToken: string, input: unknown) {
  const admin = await requireFounder(accessToken);
  const document = FeaturePageDocumentSchema.parse(input);
  const current = await exportFeaturePageDocument(accessToken);
  if (!sameFeaturePageStructure(current, document)) throw new Error("feature-page-structure-changed");
  assertFreshDocument(current, document);
  // The voice rules guard database copy too, not just the shipped catalog.
  assertFeaturePageTone(document);
  assertIncomingHubIntroTone(document);
  const diff = diffFeaturePageDocument(current, document);
  const { data, error } = await (supabaseAdmin as any).rpc("feature_page_apply_document", {
    p_document: document,
    p_actor: (admin as any).userId ?? null,
    p_source: "import",
    p_summary: diff,
  });
  if (error) throw new Error(error.message);
  return { revisionId: data as string, diff };
}


export async function listFeaturePageRevisions(accessToken: string) {
  await requireFounder(accessToken);
  const { data, error } = await (supabaseAdmin as any)
    .from("feature_page_revisions")
    .select("id, source, summary, created_at")
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row: any) => ({ id: row.id, source: row.source, summary: row.summary ?? {}, createdAt: row.created_at }));
}

export async function restoreFeaturePageRevision(accessToken: string, revisionId: string) {
  const admin = await requireFounder(accessToken);
  const { data, error } = await (supabaseAdmin as any).rpc("feature_page_restore_revision", {
    p_revision_id: revisionId,
    p_actor: (admin as any).userId ?? null,
  });
  if (error) throw new Error(error.message);
  return { revisionId: data as string };
}

/**
 * Founder view: includes drafts AND archived rows, one locale at a time.
 *
 * Archived rows deliberately stay in this list (carrying `archivedAt`) so a
 * retired feature is visible, labelled and restorable instead of vanishing.
 */
export async function listFeaturesForAdmin(
  accessToken: string,
  locale: FeatureLocale,
): Promise<FeatureEntry[]> {
  await requireFounder(accessToken);
  const { data } = await (supabaseAdmin as any)
    .from("cms_features")
    .select("*")
    .eq("locale", locale);
  const origin = currentOrigin();
  const mapped = await Promise.all(((data ?? []) as any[]).map((row) => mapRow(row, origin)));
  return sortFeatures(mapped);
}

/**
 * Founder gate for every write. The public demo hands visitors a real admin
 * session, so a founder check alone is not enough: catalog copy is global
 * content, and one visitor must never rewrite what the next one reads.
 */
async function requireFounder(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  // Founder is a system-level capability. `isSuperAdmin` only means that this
  // user created the currently active family, which is intentionally false for
  // system-owned families such as Demo Master.
  if (!(admin as any).isFounder) throw new Error("founder-required");
  assertSandboxAllowed((admin as any).familyId, "snapshot-publish");
  return admin;
}

export type FeatureWriteInput = {
  slug: string;
  locale: FeatureLocale;
  hubSlug: string;
  headline: string;
  subheadline: string;
  bodyMd: string;
  iconKey: string;
  colorKey: string;
  imagePath: string | null;
  studySlugs: string[];
  sortOrder: number;
  topRank: number | null;
  status: "draft" | "published";
  /** Omitted = keep the stored tier (PATCH). */
  tier?: FeatureTier;
  /** Omitted = keep the stored release. */
  releaseVersion?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoContentHash?: string | null;
  /**
   * A photo is a property of the feature, not of a translation, so by default
   * it lands on both language rows. Only the picture travels — never the copy.
   */
  imageAppliesToAllLocales?: boolean;
};

/**
 * Founder write. PATCH semantics are unnecessary here (the editor always sends
 * the complete feature), but the values are re-validated server-side because a
 * client payload is never trusted.
 */
export async function upsertFeature(accessToken: string, input: FeatureWriteInput) {
  const founder = await requireFounder(accessToken);
  if (!isFeatureSlug(input.slug)) throw new Error("feature-slug-invalid");

  const payload = {
    slug: input.slug,
    locale: input.locale,
    hub_slug: cleanFeatureLine(input.hubSlug, 96),
    headline: cleanFeatureLine(input.headline, MAX_FEATURE_HEADLINE),
    subheadline: cleanFeatureLine(input.subheadline, MAX_FEATURE_SUBHEADLINE),
    body_md: cleanFeatureBody(input.bodyMd),
    icon_key: coerceFeatureIcon(input.iconKey),
    color_key: coerceFeatureColor(input.colorKey),
    image_path: input.imagePath,
    study_slugs: normalizeFeatureStudies(input.studySlugs),
    sort_order: input.sortOrder,
    top_rank: input.topRank,
    status: input.status,
    seo_title: input.seoTitle,
    seo_description: input.seoDescription,
    seo_content_hash: input.seoContentHash,
    ...(input.tier !== undefined ? { tier: coerceFeatureTier(input.tier) } : {}),
    ...(input.releaseVersion !== undefined
      ? {
          release_version:
            input.releaseVersion && isReleaseVersion(input.releaseVersion) ? input.releaseVersion : null,
        }
      : {}),
    deleted_at: null,
    // Fresh token = a person saved this (the version trigger reads it).
    last_edit_token: crypto.randomUUID(),
    last_edited_by: (founder as any).userId ?? null,
  };

  const { error } = await (supabaseAdmin as any)
    .from("cms_features")
    .upsert(payload, { onConflict: "slug,locale" });
  if (error) throw new Error(error.message);

  // Tier and release belong to the feature, not to one translation.
  if (input.tier !== undefined || input.releaseVersion !== undefined) {
    const shared: Record<string, unknown> = {};
    if (input.tier !== undefined) shared.tier = (payload as any).tier;
    if (input.releaseVersion !== undefined) shared.release_version = (payload as any).release_version;
    const { error: tierError } = await (supabaseAdmin as any)
      .from("cms_features")
      .update(shared)
      .eq("slug", input.slug)
      .neq("locale", input.locale);
    if (tierError) throw new Error(tierError.message);
  }

  if (input.imageAppliesToAllLocales !== false) {
    // PATCH the sibling translation: only `image_path` is written, so the other
    // language keeps every word it had.
    const { error: siblingError } = await (supabaseAdmin as any)
      .from("cms_features")
      .update({ image_path: input.imagePath })
      .eq("slug", input.slug)
      .neq("locale", input.locale);
    if (siblingError) throw new Error(siblingError.message);
  }
  return { ok: true };
}

/** Archive: the card disappears from every visitor surface but stays keepable. */
export async function softDeleteFeature(accessToken: string, slug: string) {
  await requireFounder(accessToken);
  const { error } = await (supabaseAdmin as any)
    .from("cms_features")
    .update({ deleted_at: new Date().toISOString() })
    .eq("slug", slug);
  if (error) throw new Error(error.message);
  return { ok: true };
}

/** Bring an archived card back — both locales at once, they are one feature. */
export async function restoreFeature(accessToken: string, slug: string) {
  await requireFounder(accessToken);
  const { error } = await (supabaseAdmin as any)
    .from("cms_features")
    .update({ deleted_at: null })
    .eq("slug", slug);
  if (error) throw new Error(error.message);
  return { ok: true };
}

/** Founder reorder — dense sort values for one locale. */
export async function reorderFeatures(
  accessToken: string,
  order: Array<{ slug: string; sortOrder: number }>,
) {
  await requireFounder(accessToken);
  for (const entry of order) {
    if (!isFeatureSlug(entry.slug)) continue;
    await (supabaseAdmin as any)
      .from("cms_features")
      .update({ sort_order: entry.sortOrder })
      .eq("slug", entry.slug);
  }
  return { ok: true };
}

/** The copy the sync last wrote, as one comparable string. */
function catalogCopyMarker(headline: string, subheadline: string, bodyMd: string) {
  return [headline ?? "", subheadline ?? "", bodyMd ?? ""].join("\u0001");
}

/**
 * Sync the code catalog into the database.
 *
 * Inserts anything missing and keeps structural fields (area, icon, colour,
 * order, top rank) in step with the code — that part is always safe, because
 * structure is owned by the code.
 *
 * Copy is different: a reviewed JSON import or an in-app rewrite is editorial
 * work that must survive a routine sync. Every sync remembers the copy it wrote
 * (`catalog_copy_hash`); the next run only refreshes a text while the stored
 * wording still matches that marker. Any editorial change breaks the match and
 * the row is counted as `skipped` and left untouched. A whole-page snapshot is
 * written first, so even the copy this does overwrite stays recoverable through
 * the same history as an import.
 */
export async function syncFeatureCatalog(accessToken: string) {
  const admin = await requireFounder(accessToken);
  const rows = featureCatalogRows();

  const { data: existingRows } = await (supabaseAdmin as any)
    .from("cms_features")
    .select("slug, locale, headline, subheadline, body_md, catalog_copy_hash, seo_title, seo_description, seo_content_hash, created_at, updated_at, deleted_at");
  const existing = new Map<string, any>();
  for (const row of (existingRows ?? []) as any[]) {
    existing.set(`${row.slug}:${row.locale}`, row);
  }

  const { data: snapshotBatch, error: snapshotError } = await (supabaseAdmin as any).rpc("feature_page_snapshot", {
    p_actor: (admin as any).userId ?? null,
    p_source: "sync",
    p_summary: { catalogRows: rows.length },
  });
  if (snapshotError) throw new Error(snapshotError.message);

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let removed = 0;

  for (const row of rows) {
    const found = existing.get(`${row.slug}:${row.locale}`);
    const structural = {
      hub_slug: row.hubSlug,
      icon_key: row.icon,
      color_key: row.color,
      sort_order: row.sortOrder,
      top_rank: row.topRank,
      study_slugs: row.studySlugs,
      status: "published",
    };
    const copy = {
      headline: row.headline,
      subheadline: row.subheadline,
      body_md: row.bodyMd,
    };

    if (!found) {
      const { error } = await (supabaseAdmin as any)
        .from("cms_features")
        .insert({
          slug: row.slug,
          locale: row.locale,
          ...structural,
          ...copy,
          catalog_copy_hash: catalogCopyMarker(row.headline, row.subheadline, row.bodyMd),
          seo_content_hash: featureContentFingerprint(row),
          // Tier is only seeded on insert; afterwards it is the founder's call.
          tier: row.tier,
          release_version: row.releaseVersion,
          deleted_at: null,
        });
      if (error) throw new Error(error.message);
      inserted += 1;
      continue;
    }

    // Still exactly the text the last sync wrote? Then the catalog is allowed to
    // refresh it. Otherwise somebody rewrote it in the app or through a reviewed
    // import — that wording is the newer truth and stays. Archive decisions are
    // never touched: an archived card stays archived until restored by hand.
    const marker = catalogCopyMarker(found.headline ?? "", found.subheadline ?? "", found.body_md ?? "");
    const inSyncWithCatalog = found.catalog_copy_hash
      ? found.catalog_copy_hash === marker
      : String(found.updated_at ?? "") === String(found.created_at ?? "");
    const { error } = await (supabaseAdmin as any)
      .from("cms_features")
      .update(inSyncWithCatalog
        ? {
            ...structural,
            ...copy,
            catalog_copy_hash: catalogCopyMarker(row.headline, row.subheadline, row.bodyMd),
            // The fingerprint tracks automatic metadata too, but an editorial
            // fingerprint must keep pointing at the wording it reviewed.
            ...(found.seo_title || found.seo_description ? {} : { seo_content_hash: featureContentFingerprint(row) }),
          }
        : structural)
      .eq("slug", row.slug)
      .eq("locale", row.locale);
    if (error) throw new Error(error.message);
    // The version trigger records this as an automatic ("system") change.
    if (inSyncWithCatalog) updated += 1;
    else skipped += 1;
  }

  // A feature we stopped shipping must stop being advertised. Soft delete only,
  // so a wrong removal is recoverable and the founder's wording is not lost.
  const wanted = new Set(rows.map((row) => `${row.slug}:${row.locale}`));
  for (const [key, row] of existing) {
    if (wanted.has(key)) continue;
    if (row.deleted_at) continue;
    const { error } = await (supabaseAdmin as any)
      .from("cms_features")
      .update({ deleted_at: new Date().toISOString() })
      .eq("slug", row.slug)
      .eq("locale", row.locale);
    if (error) throw new Error(error.message);
    removed += 1;
  }

  const intros = await syncHubIntros((admin as any).userId ?? null, (snapshotBatch as string) ?? null);

  return { inserted, updated, skipped, removed, total: rows.length, ...intros };
}

/**
 * Keep the Founder's Hub intros in step with the catalog.
 *
 * Same contract as the cards: the shipped text is written while the stored
 * wording is still the one the last sync wrote, an editorial rewrite is left
 * alone (`introsSkipped`), and a screen whose live cards no longer match the
 * cards the intro was written for is reported as `introsFlagged` so the founder
 * knows which introduction to re-read. Nothing is created here — a screen
 * without a CMS page or guidance block is reported, never invented.
 */
async function syncHubIntros(actorId: string | null, batchId: string | null) {
  const rows = hubIntroCatalogRows();

  const [{ data: pageRows }, { data: cardRows }] = await Promise.all([
    (supabaseAdmin as any)
      .from("cms_pages")
      .select("id, slug, locale, hero_subheadline")
      .like("slug", "hub-%")
      .is("deleted_at", null),
    (supabaseAdmin as any)
      .from("cms_features")
      .select("slug, hub_slug")
      .eq("locale", "de")
      .is("deleted_at", null),
  ]);

  const pageIds = ((pageRows ?? []) as any[]).map((row) => row.id);
  const { data: blockRows } = pageIds.length
    ? await (supabaseAdmin as any)
        .from("cms_page_blocks")
        .select("id, page_id, eyebrow, label, content_md, catalog_copy_hash")
        .eq("slot_key", "guidance")
        .in("page_id", pageIds)
        .is("deleted_at", null)
    : { data: [] };

  const pageBy = new Map(((pageRows ?? []) as any[]).map((row) => [`${row.slug}:${row.locale}`, row]));
  const blockBy = new Map(((blockRows ?? []) as any[]).map((row) => [row.page_id, row]));

  let introsInserted = 0;
  let introsUpdated = 0;
  let introsSkipped = 0;
  const introsMissing: string[] = [];

  for (const row of rows) {
    const page = pageBy.get(`${row.hubSlug}:${row.locale}`);
    const block = page ? blockBy.get(page.id) : null;
    if (!page || !block) {
      introsMissing.push(`${row.locale}:${row.hubSlug}`);
      continue;
    }
    const stored = catalogCopyMarker(page.hero_subheadline ?? "", "", block.content_md ?? "");
    const marker = catalogCopyMarker(row.previewLine, "", row.bodyMd);
    const empty = !((block.content_md ?? "").trim());
    const inSync = empty || (block.catalog_copy_hash ? block.catalog_copy_hash === stored : false);
    if (!inSync) {
      introsSkipped += 1;
      continue;
    }
    // Versioning happens in the database: the cms_page_blocks trigger writes
    // the previous text into the one shared history as a System version.
    void actorId;
    void batchId;
    const [{ error: blockError }, { error: pageError }] = await Promise.all([
      (supabaseAdmin as any)
        .from("cms_page_blocks")
        .update({ content_md: row.bodyMd, catalog_copy_hash: marker })
        .eq("id", block.id),
      (supabaseAdmin as any)
        .from("cms_pages")
        .update({ hero_subheadline: row.previewLine })
        .eq("id", page.id),
    ]);
    if (blockError) throw new Error(blockError.message);
    if (pageError) throw new Error(pageError.message);
    if (empty) introsInserted += 1;
    else introsUpdated += 1;
  }

  // Which screens changed their card line-up since the intro was written?
  const liveCards = new Map<string, string[]>();
  for (const card of ((cardRows ?? []) as any[])) {
    if (!card.hub_slug) continue;
    const list = liveCards.get(card.hub_slug) ?? [];
    list.push(card.slug);
    liveCards.set(card.hub_slug, list);
  }
  const introsFlagged = driftedHubIntroSlugs(liveCards);

  return { introsInserted, introsUpdated, introsSkipped, introsFlagged, introsMissing };
}

/* ---------------------------------------------------------------------------
 * Feature photos
 *
 * Pictures live in the private `cms` bucket under `feature/<slug>/<ts>.<ext>`.
 * The folder is the history: replacing a picture never deletes the old object,
 * so the founder can put an earlier photo back without a new upload. Every
 * entry point re-verifies the founder gate — the CMS ticket path is guarded by
 * a page id we do not have here, and a feature is global content.
 * ------------------------------------------------------------------------- */

function featureImagePrefix(slug: string) {
  if (!isFeatureSlug(slug)) throw new Error("feature-slug-invalid");
  return `feature/${slug}`;
}

/** Signed upload ticket. The key is minted here, never sent by the browser. */
export async function createFeatureImageTicket(
  accessToken: string,
  input: { slug: string; extension: string },
) {
  await requireFounder(accessToken);
  const extension =
    (input.extension || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
  const objectPath = `${featureImagePrefix(input.slug)}/${Date.now()}.${extension}`;
  const guard = safeCmsMediaPath(objectPath);
  if (!guard.ok) throw new Error(`feature-upload-path-${guard.reason}`);

  const { data, error } = await supabaseAdmin.storage
    .from(CMS_BUCKET)
    .createSignedUploadUrl(guard.path, { upsert: false });
  if (error || !data) throw new Error("feature-upload-url-failed");
  return { storagePath: guard.path, token: data.token };
}

/** Display URL for an object the founder just uploaded or picked. */
export async function getFeatureImageUrl(accessToken: string, path: string) {
  await requireFounder(accessToken);
  const guard = safeCmsMediaPath(path);
  if (!guard.ok) throw new Error(`feature-image-path-${guard.reason}`);
  return { url: await resolveCmsMediaUrl(guard.path) };
}

/** Every picture ever uploaded for this feature, newest first. */
export async function listFeatureImages(accessToken: string, slug: string) {
  await requireFounder(accessToken);
  const prefix = featureImagePrefix(slug);
  const { data, error } = await supabaseAdmin.storage
    .from(CMS_BUCKET)
    .list(prefix, { limit: 60, sortBy: { column: "name", order: "desc" } });
  if (error) throw new Error(error.message);

  const paths = (data ?? [])
    .filter((entry) => entry.name && !entry.name.endsWith("/"))
    .map((entry) => `${prefix}/${entry.name}`);

  return Promise.all(
    paths.map(async (path) => ({ path, url: await resolveCmsMediaUrl(path) })),
  );
}

/** Hard delete of one stored picture — only inside this feature's folder. */
export async function deleteFeatureImage(accessToken: string, slug: string, path: string) {
  await requireFounder(accessToken);
  const guard = safeCmsMediaPath(path);
  if (!guard.ok) throw new Error(`feature-image-path-${guard.reason}`);
  if (!guard.path.startsWith(`${featureImagePrefix(slug)}/`)) {
    throw new Error("feature-image-path-foreign");
  }
  const { error } = await supabaseAdmin.storage.from(CMS_BUCKET).remove([guard.path]);
  if (error) throw new Error(error.message);

  // Drop the reference from any row still pointing at the deleted object.
  await (supabaseAdmin as any)
    .from("cms_features")
    .update({ image_path: null })
    .eq("slug", slug)
    .eq("image_path", guard.path);
  return { ok: true as const };
}

/** Public study pills for editorial guide pages — same resolver as feature cards. */
export async function listGuideStudies(slugs: string[], locale: "de" | "en"): Promise<CmsGalleryFeature["linkedStudies"]> {
  if (slugs.length === 0) return [];
  const { data } = await (publicReadClient() as any)
    .from("science_studies")
    .select("slug, title, why_title, journal, year, locale, cover_image_path")
    .eq("status", "published")
    .in("slug", slugs);
  const origin = currentOrigin();
  const resolved = resolveLinkedStudies(slugs, (data ?? []) as any[], locale, origin && isAllowedOrigin(origin) ? origin : DEFAULT_APP_ORIGIN);
  return slugs.flatMap((s) => { const st = resolved.get(s); return st ? [st] : []; });
}
