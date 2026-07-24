import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  activateSymbolSet,
  createActivityConcept,
  createSymbolAssetUpload,
  createSymbolSet,
  generateAndSaveSymbolAsset,
  getAdminSymbolsState,
  listSymbolAssetHistory,
  reactivateSymbolAsset,
  removeActivityConcept,
  updateActivityConcept,
  updateSymbolSet,
  upsertFamilyTagSetting,
  upsertSymbolAsset,
} from "./adminSymbols.server";

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });

const SymbolsStateSchema = AccessTokenSchema.extend({
  selectedSetId: z.string().uuid().nullable().optional(),
});

const ConceptSchema = AccessTokenSchema.extend({
  conceptId: z.string().uuid().optional(),
  label: z.string().min(1).max(120),
  conceptKey: z.string().max(90).optional(),
  tags: z.array(z.string().max(40)).max(20).nullable().optional(),
  defaultMinDurationSeconds: z.number().int().min(0).max(24 * 60 * 60).optional(),
  /** Default estimated block duration (in minutes) used when dragging this concept onto a day/template. */
  defaultEstimatedDurationMinutes: z.number().int().min(0).max(24 * 60).nullable().optional(),
  defaultSafeSpace: z.boolean().optional(),
  parentConceptId: z.string().uuid().nullable().optional(),
  activityPrompt: z.string().max(1000).nullable().optional(),
  /** Phase 5 (legacy free-text fallback) — kept for now. */
  location: z.string().max(80).nullable().optional(),
  cognitiveLoad: z.enum(["easy", "medium", "hard"]).nullable().optional(),
  /** Phase 5 — parent memo (NOT sent to LLM). */
  behaviorNotes: z.string().max(2000).nullable().optional(),
  /** Phase 5.1 — Monotropism data model. */
  locationId: z.string().uuid().nullable().optional(),
  energyImpact: z.enum(["charge", "drain", "neutral"]).nullable().optional(),
  hyperfocusRisk: z.boolean().optional(),
  requiresTransitionSupport: z.boolean().optional(),
  cognitiveLoadInt: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable().optional(),
  /** Epic 2 — Pastel tint for Admin/Parent views only (stripped for Kid View). */
  color: z.enum(["blue", "pink", "mint", "peach", "lavender"]).nullable().optional(),
});

const UpdateConceptSchema = ConceptSchema.extend({ conceptId: z.string().uuid() });

const RemoveConceptSchema = AccessTokenSchema.extend({ conceptId: z.string().uuid() });

const SymbolSetSchema = AccessTokenSchema.extend({
  setId: z.string().uuid().optional(),
  name: z.string().min(1).max(120),
  description: z.string().max(240).nullable().optional(),
  licenseNotes: z.string().max(240).nullable().optional(),
  designPrompt: z.string().max(2000).nullable().optional(),
});

const UpdateSymbolSetSchema = SymbolSetSchema.extend({ setId: z.string().uuid() });

const ActivateSetSchema = AccessTokenSchema.extend({ setId: z.string().uuid() });

const AssetUploadSchema = AccessTokenSchema.extend({
  setId: z.string().uuid(),
  conceptId: z.string().uuid(),
  fileName: z.string().min(1).max(160),
  fileSizeBytes: z.number().int().positive().max(300 * 1024),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
});

const AssetSchema = AccessTokenSchema.extend({
  setId: z.string().uuid(),
  conceptId: z.string().uuid(),
  storagePath: z.string().min(1),
  altText: z.string().max(180),
  visualComplexity: z.number().int().min(1).max(5),
  optimization: z
    .object({
      originalSizeBytes: z.number().int().positive().optional(),
      optimizedSizeBytes: z.number().int().positive().optional(),
      width: z.number().int().positive().optional(),
      height: z.number().int().positive().optional(),
      mimeType: z.string().max(80).optional(),
    })
    .optional(),
});

export const getAdminSymbols = createServerFn({ method: "POST" })
  .inputValidator((data) => SymbolsStateSchema.parse(data))
  .handler(async ({ data }) => getAdminSymbolsState(data.accessToken, data.selectedSetId));

export const createAdminActivityConcept = createServerFn({ method: "POST" })
  .inputValidator((data) => ConceptSchema.parse(data))
  .handler(async ({ data }) => createActivityConcept(data.accessToken, data));

export const updateAdminActivityConcept = createServerFn({ method: "POST" })
  .inputValidator((data) => UpdateConceptSchema.parse(data))
  .handler(async ({ data }) => updateActivityConcept(data.accessToken, data.conceptId, data));

export const deleteAdminActivityConcept = createServerFn({ method: "POST" })
  .inputValidator((data) => RemoveConceptSchema.parse(data))
  .handler(async ({ data }) => removeActivityConcept(data.accessToken, data.conceptId));

export const createAdminSymbolSet = createServerFn({ method: "POST" })
  .inputValidator((data) => SymbolSetSchema.parse(data))
  .handler(async ({ data }) => createSymbolSet(data.accessToken, data));

export const updateAdminSymbolSet = createServerFn({ method: "POST" })
  .inputValidator((data) => UpdateSymbolSetSchema.parse(data))
  .handler(async ({ data }) => updateSymbolSet(data.accessToken, data.setId, data));

export const activateAdminSymbolSet = createServerFn({ method: "POST" })
  .inputValidator((data) => ActivateSetSchema.parse(data))
  .handler(async ({ data }) => activateSymbolSet(data.accessToken, data.setId));

export const createAdminSymbolAssetUploadUrl = createServerFn({ method: "POST" })
  .inputValidator((data) => AssetUploadSchema.parse(data))
  .handler(async ({ data }) => createSymbolAssetUpload(data.accessToken, data));

export const saveAdminSymbolAsset = createServerFn({ method: "POST" })
  .inputValidator((data) => AssetSchema.parse(data))
  .handler(async ({ data }) => upsertSymbolAsset(data.accessToken, data));

const GenerateSchema = ActivateSetSchema.extend({
  conceptId: z.string().uuid(),
  activityPromptOverride: z.string().max(1000).nullable().optional(),
});

export const generateAndSaveAdminSymbolAsset = createServerFn({ method: "POST" })
  .inputValidator((data) => GenerateSchema.parse(data))
  .handler(async ({ data }) =>
    generateAndSaveSymbolAsset(data.accessToken, data.setId, data.conceptId, {
      activityPromptOverride: data.activityPromptOverride ?? null,
    }),
  );

const HistorySchema = ActivateSetSchema.extend({ conceptId: z.string().uuid() });

export const listAdminSymbolAssetHistory = createServerFn({ method: "POST" })
  .inputValidator((data) => HistorySchema.parse(data))
  .handler(async ({ data }) =>
    listSymbolAssetHistory(data.accessToken, { setId: data.setId, conceptId: data.conceptId }),
  );

const ReactivateSchema = ActivateSetSchema.extend({
  conceptId: z.string().uuid(),
  assetId: z.string().uuid(),
});

export const reactivateAdminSymbolAsset = createServerFn({ method: "POST" })
  .inputValidator((data) => ReactivateSchema.parse(data))
  .handler(async ({ data }) =>
    reactivateSymbolAsset(data.accessToken, {
      setId: data.setId,
      conceptId: data.conceptId,
      assetId: data.assetId,
    }),
  );

const TagSettingSchema = AccessTokenSchema.extend({
  tagName: z.string().min(1).max(40),
  lucideIcon: z.string().max(60).nullable(),
});

export const upsertAdminFamilyTagSetting = createServerFn({ method: "POST" })
  .inputValidator((data) => TagSettingSchema.parse(data))
  .handler(async ({ data }) => upsertFamilyTagSetting(data.accessToken, { tagName: data.tagName, lucideIcon: data.lucideIcon }));
