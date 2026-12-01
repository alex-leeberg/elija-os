/**
 * features.functions.ts — server-function boundary for the feature catalog.
 *
 * The list read is public (RLS restricts it to published rows). Everything that
 * writes requires a founder access token, re-verified in the server layer.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const LocaleSchema = z.enum(["de", "en"]);
const SlugSchema = z
  .string()
  .min(1)
  .max(96)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const TokenSchema = z.object({ accessToken: z.string().min(1) });

export const fetchPublicFeatures = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ locale: LocaleSchema.default("de") }).parse(data))
  .handler(async ({ data }) => {
    const { listPublicFeatures } = await import("./features.server");
    return listPublicFeatures(data.locale);
  });

export const fetchPublicFeatureArticle = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ locale: LocaleSchema.default("de") }).parse(data))
  .handler(async ({ data }) => {
    // Visitors never see an error here: if the database cannot answer, the
    // shipped main features stand in (no photos, no changelog) and we log it.
    try {
      const { getPublicFeatureArticle } = await import("./features.server");
      const article = await getPublicFeatureArticle(data.locale);
      if (article.sections.some((s) => s.features.length > 0)) return article;
      console.error("[features:fallback] empty feature list", { locale: data.locale });
    } catch (error) {
      console.error("[features:fallback] feature list failed", { locale: data.locale, error: error instanceof Error ? error.message : String(error) });
    }
    const { fallbackFeatureSections } = await import("@elija-os/core/features/featureFallback");
    return { locale: data.locale, changelog: [], letterMedia: [], sections: fallbackFeatureSections(data.locale) } as unknown as Awaited<ReturnType<typeof import("./features.server").getPublicFeatureArticle>>;
  });

export const fetchPublicFeature = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ slug: SlugSchema, locale: LocaleSchema.default("de") }).parse(data))
  .handler(async ({ data }) => {
    const { getPublicFeature } = await import("./features.server");
    return getPublicFeature(data.slug, data.locale);
  });

export const fetchAdminFeatures = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.extend({ locale: LocaleSchema }).parse(data))
  .handler(async ({ data }) => {
    const { listFeaturesForAdmin } = await import("./features.server");
    return listFeaturesForAdmin(data.accessToken, data.locale);
  });

export const saveFeature = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    TokenSchema.extend({
      slug: SlugSchema,
      locale: LocaleSchema,
      hubSlug: z.string().min(1).max(96),
      headline: z.string().max(120),
      subheadline: z.string().max(300),
      bodyMd: z.string().max(4000),
      iconKey: z.string().max(40),
      colorKey: z.string().max(40),
      imagePath: z.string().max(300).nullable().default(null),
      studySlugs: z.array(z.string().max(96)).max(8).default([]),
      sortOrder: z.number().int().min(0).max(9999).default(0),
      topRank: z.number().int().min(1).max(5).nullable().default(null),
      status: z.enum(["draft", "published"]).default("published"),
      seoTitle: z.string().max(70).nullable().optional(),
      seoDescription: z.string().max(180).nullable().optional(),
      seoContentHash: z.string().max(64).nullable().optional(),
      imageAppliesToAllLocales: z.boolean().default(true),
      tier: z.enum(["major", "update", "internal"]).optional(),
      releaseVersion: z.string().regex(/^\d+\.\d+(?:\.\d+)?$/).nullable().optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { accessToken, ...input } = data;
    const { upsertFeature } = await import("./features.server");
    return upsertFeature(accessToken, input);
  });

export const deleteFeature = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.extend({ slug: SlugSchema }).parse(data))
  .handler(async ({ data }) => {
    const { softDeleteFeature } = await import("./features.server");
    return softDeleteFeature(data.accessToken, data.slug);
  });

/** Founder-only: bring an archived feature card back onto the public surfaces. */
export const restoreFeatureFn = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.extend({ slug: SlugSchema }).parse(data))
  .handler(async ({ data }) => {
    const { restoreFeature } = await import("./features.server");
    return restoreFeature(data.accessToken, data.slug);
  });

export const sortFeaturesFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    TokenSchema.extend({
      order: z
        .array(z.object({ slug: SlugSchema, sortOrder: z.number().int().min(0).max(9999) }))
        .max(200),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { reorderFeatures } = await import("./features.server");
    return reorderFeatures(data.accessToken, data.order);
  });

/** Founder-only: pull the code catalog into the database. */
export const syncFeatures = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { syncFeatureCatalog } = await import("./features.server");
    return syncFeatureCatalog(data.accessToken);
  });

export const exportFeaturePageFn = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { exportFeaturePageDocument } = await import("./features.server");
    return exportFeaturePageDocument(data.accessToken);
  });

export const previewFeaturePageImportFn = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.extend({ document: z.unknown() }).parse(data))
  .handler(async ({ data }) => {
    const { previewFeaturePageImport } = await import("./features.server");
    return previewFeaturePageImport(data.accessToken, data.document);
  });

export const importFeaturePageFn = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.extend({ document: z.unknown() }).parse(data))
  .handler(async ({ data }) => {
    const { importFeaturePageDocument } = await import("./features.server");
    return importFeaturePageDocument(data.accessToken, data.document);
  });

export const listFeaturePageRevisionsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { listFeaturePageRevisions } = await import("./features.server");
    return listFeaturePageRevisions(data.accessToken);
  });

export const restoreFeaturePageRevisionFn = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.extend({ revisionId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { restoreFeaturePageRevision } = await import("./features.server");
    return restoreFeaturePageRevision(data.accessToken, data.revisionId);
  });

/* --- Feature photos: founder-only upload, reuse and delete ---------------- */

export const createFeatureImageTicketFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    TokenSchema.extend({ slug: SlugSchema, extension: z.string().min(1).max(5) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { createFeatureImageTicket } = await import("./features.server");
    return createFeatureImageTicket(data.accessToken, {
      slug: data.slug,
      extension: data.extension,
    });
  });

export const getFeatureImageUrlFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    TokenSchema.extend({ path: z.string().min(3).max(300) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { getFeatureImageUrl } = await import("./features.server");
    return getFeatureImageUrl(data.accessToken, data.path);
  });

export const listFeatureImagesFn = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.extend({ slug: SlugSchema }).parse(data))
  .handler(async ({ data }) => {
    const { listFeatureImages } = await import("./features.server");
    return listFeatureImages(data.accessToken, data.slug);
  });

export const deleteFeatureImageFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    TokenSchema.extend({ slug: SlugSchema, path: z.string().min(3).max(300) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { deleteFeatureImage } = await import("./features.server");
    return deleteFeatureImage(data.accessToken, data.slug, data.path);
  });

/** Version shown in Settings: newest published changelog release. */
export const fetchCurrentAppVersion = createServerFn({ method: "GET" }).handler(async () => {
  const { getCurrentAppVersion } = await import("./features.server");
  return { version: await getCurrentAppVersion().catch(() => null) };
});

export const fetchAdminReleases = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { listReleasesForAdmin } = await import("./features.server");
    return listReleasesForAdmin(data.accessToken);
  });

export const fetchGuideStudies = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ locale: LocaleSchema.default("de"), slugs: z.array(SlugSchema).max(24) }).parse(data))
  .handler(async ({ data }) => {
    const { listGuideStudies } = await import("./features.server");
    try { return await listGuideStudies(data.slugs, data.locale); } catch { return []; }
  });
