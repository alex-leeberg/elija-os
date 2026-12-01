import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { IMAGE_PRESETS } from "@elija-os/core/images/compressImage";

import {
  activateSymbolSet,
  createActivityConcept,
  createSymbolAssetUpload,
  createTagCoverUpload,
  createSymbolSet,
  deleteSymbolAssetVersion,
  duplicateActivityConcept,
  generateAndSaveSymbolAsset,
  getAdminSymbolsState,
  listSymbolAssetHistory,
  reactivateSymbolAsset,
  removeActivityConcept,
  updateActivityConcept,
  updateSymbolSet,
  upsertFamilyTagSetting,
  upsertSymbolAsset,
  setSymbolAssetsContentType,
  suggestMicroSteps,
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
  energyStepV2: z.enum(["charge2", "charge1", "neutral", "drain1", "drain2"]).nullable().optional(),
  afterglowTendency: z.enum(["none", "may", "often"]).nullable().optional(),
  startFeel: z.enum(["loves", "easy", "nudge", "resists", "meltdown"]).nullable().optional(),
  afterBattery: z.enum(["charged", "recovered", "same", "tired", "empty"]).nullable().optional(),
  afterglowOverride: z.enum(["none", "may", "often"]).nullable().optional(),
  hyperfocusRisk: z.boolean().optional(),
  requiresTransitionSupport: z.boolean().optional(),
  cognitiveLoadInt: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable().optional(),
  /** Epic 2 — Pastel tint for Admin/Parent views only (stripped for Kid View). */
  color: z.enum(["blue", "pink", "mint", "peach", "lavender"]).nullable().optional(),
  /** Spoonfeeding — micro-steps (a step is an activity with a parent). */
  stepPosition: z.number().int().min(0).max(999).nullable().optional(),
  microStepsMode: z.enum(["off", "on_request", "always"]).nullable().optional(),
  microStepSeconds: z.number().int().min(0).max(1800).nullable().optional(),
  microStepsHandsOff: z.boolean().nullable().optional(),
  /** Auto-Log: the one question this activity asks when it is ticked off. */
  autologKind: z
    // `none` = the family's explicit "asks nothing"; `null` = inherit the
    // curated default from the shared vocabulary.
    .enum(["food", "weight", "medication", "sleep", "bowel", "note", "none"])
    .nullable()
    .optional(),
  autologEnabled: z.boolean().nullable().optional(),
  childChoiceMode: z.enum(["free_choice", "flexible", "fixed_anchor"]).optional(),
  flowChoiceReleased: z.boolean().nullable().optional(),
  isBedtime: z.boolean().nullable().optional(),
  focusIcon: z.string().max(40).nullable().optional(),
});


const UpdateConceptSchema = ConceptSchema.extend({
  conceptId: z.string().uuid(),
  /** Founder-only: push label/prompt/tags to families that never edited them. */
  propagateToAllFamilies: z.boolean().optional(),
});

const RemoveConceptSchema = AccessTokenSchema.extend({ conceptId: z.string().uuid() });

const SymbolSetSchema = AccessTokenSchema.extend({
  setId: z.string().uuid().optional(),
  name: z.string().min(1).max(120),
  description: z.string().max(240).nullable().optional(),
  licenseNotes: z.string().max(240).nullable().optional(),
  designPrompt: z.string().max(2000).nullable().optional(),
  designType: z.enum(["vector", "photo"]).nullable().optional(),
  hardConstraints: z.string().max(1200).nullable().optional(),

});

const UpdateSymbolSetSchema = SymbolSetSchema.extend({ setId: z.string().uuid() });

const ActivateSetSchema = AccessTokenSchema.extend({ setId: z.string().uuid() });

const AssetUploadSchema = AccessTokenSchema.extend({
  setId: z.string().uuid(),
  conceptId: z.string().uuid(),
  fileName: z.string().min(1).max(160),
  // Same ceiling as the browser compressor and the upload gate — a second,
  // stricter number here silently rejected every replacement above 300 KB.
  fileSizeBytes: z.number().int().positive().max(IMAGE_PRESETS.symbol.hardMaxBytes),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  /** Theme Store privacy declaration — a personal photo blocks community sharing. */
  contentType: z.enum(["ai_based", "personal_photo"]).optional(),
});


const AssetSchema = AccessTokenSchema.extend({
  setId: z.string().uuid(),
  conceptId: z.string().uuid(),
  storagePath: z.string().min(1),
  altText: z.string().max(180),
  visualComplexity: z.number().int().min(1).max(5),
  /** Required: a dropped declaration used to silently downgrade to a photo. */
  contentType: z.enum(["ai_based", "personal_photo"]),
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
  .handler(async ({ data }) =>
    updateActivityConcept(data.accessToken, data.conceptId, data, {
      propagateToAllFamilies: data.propagateToAllFamilies === true,
    }),
  );

export const deleteAdminActivityConcept = createServerFn({ method: "POST" })
  .inputValidator((data) => RemoveConceptSchema.parse(data))
  .handler(async ({ data }) => removeActivityConcept(data.accessToken, data.conceptId));

export const duplicateAdminActivityConcept = createServerFn({ method: "POST" })
  .inputValidator((data) => RemoveConceptSchema.parse(data))
  .handler(async ({ data }) => duplicateActivityConcept(data.accessToken, data.conceptId));

/** Proposal only — nothing is written until the parent confirms in the drawer. */
export const suggestAdminMicroSteps = createServerFn({ method: "POST" })
  .inputValidator((data) => RemoveConceptSchema.parse(data))
  .handler(async ({ data }) => suggestMicroSteps(data.accessToken, data.conceptId));

/** Tappable repair for a silent activity, plus the founder's catch-up run. */
export const recordAdminConceptVoice = createServerFn({ method: "POST" })
  .inputValidator((data) => RemoveConceptSchema.parse(data))
  .handler(async ({ data }) => {
    const { recordConceptVoiceNow } = await import("./adminSymbols.server");
    return recordConceptVoiceNow(data.accessToken, data.conceptId);
  });

export const recordAdminMissingConceptVoices = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { recordMissingConceptVoices } = await import("./adminSymbols.server");
    return recordMissingConceptVoices(data.accessToken);
  });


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

const AssetContentTypeSchema = AccessTokenSchema.extend({
  setId: z.string().uuid(),
  assetIds: z.array(z.string().uuid()).max(500).nullable().optional(),
  contentType: z.enum(["ai_based", "personal_photo"]),
});

/** Retroactive privacy correction for one asset or a whole set. */
export const setAdminSymbolAssetContentType = createServerFn({ method: "POST" })
  .inputValidator((data) => AssetContentTypeSchema.parse(data))
  .handler(async ({ data }) =>
    setSymbolAssetsContentType(data.accessToken, {
      setId: data.setId,
      assetIds: data.assetIds ?? null,
      contentType: data.contentType,
    }),
  );

const GenerateSchema = ActivateSetSchema.extend({
  conceptId: z.string().uuid(),
  activityPromptOverride: z.string().max(1000).nullable().optional(),
  modelKey: z.string().max(80).nullable().optional(),
});

export const generateAndSaveAdminSymbolAsset = createServerFn({ method: "POST" })
  .inputValidator((data) => GenerateSchema.parse(data))
  .handler(async ({ data }) =>
    generateAndSaveSymbolAsset(data.accessToken, data.setId, data.conceptId, {
      activityPromptOverride: data.activityPromptOverride ?? null,
      modelKey: data.modelKey ?? null,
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

export const deleteAdminSymbolAssetVersion = createServerFn({ method: "POST" })
  .inputValidator((data) => ReactivateSchema.parse(data))
  .handler(async ({ data }) =>
    deleteSymbolAssetVersion(data.accessToken, {
      setId: data.setId,
      conceptId: data.conceptId,
      assetId: data.assetId,
    }),
  );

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
  /** Every field is optional: omitted ⇒ the stored value stays untouched. */
  lucideIcon: z.string().max(60).nullable().optional(),
  /** Omit to keep the current category cover; `null` clears it to auto. */
  coverSymbolAssetId: z.string().uuid().nullable().optional(),
  displayLabel: z.string().max(60).nullable().optional(),
  kidLabel: z.string().max(30).nullable().optional(),
  kidCoverPath: z.string().max(400).nullable().optional(),
  /** How the child's category tile is painted. */
  kidCoverMode: z.enum(["collage", "image"]).optional(),
  kidVisible: z.boolean().optional(),
  /** Founder-only: also write the shared standard for every account. */
  applyToAllAccounts: z.boolean().optional(),
});


export const upsertAdminFamilyTagSetting = createServerFn({ method: "POST" })
  .inputValidator((data) => TagSettingSchema.parse(data))
  .handler(async ({ data }) =>
    upsertFamilyTagSetting(data.accessToken, {
      tagName: data.tagName,
      ...(data.lucideIcon !== undefined ? { lucideIcon: data.lucideIcon } : {}),
      ...(data.coverSymbolAssetId !== undefined
        ? { coverSymbolAssetId: data.coverSymbolAssetId }
        : {}),
      ...(data.displayLabel !== undefined ? { displayLabel: data.displayLabel } : {}),
      ...(data.kidLabel !== undefined ? { kidLabel: data.kidLabel } : {}),
      ...(data.kidCoverPath !== undefined ? { kidCoverPath: data.kidCoverPath } : {}),
      ...(data.kidCoverMode !== undefined ? { kidCoverMode: data.kidCoverMode } : {}),
      ...(data.kidVisible !== undefined ? { kidVisible: data.kidVisible } : {}),
      ...(data.applyToAllAccounts !== undefined
        ? { applyToAllAccounts: data.applyToAllAccounts }
        : {}),
    }),
  );


/** Upload ticket for a category cover picture (never a symbol asset row). */
export const createTagCoverUploadFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      tagName: z.string().min(1).max(40),
      fileName: z.string().min(1).max(200),
      fileSizeBytes: z.number().int().positive(),
      mimeType: z.string().min(3).max(80),
      shared: z.boolean().optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => createTagCoverUpload(data.accessToken, data));

/* ──────────────────────────────────────────────────────────────────────────
 * Theme Store — community sharing, forking, reporting, moderation
 * ────────────────────────────────────────────────────────────────────────── */

const SetIdSchema = AccessTokenSchema.extend({ setId: z.string().uuid() });

/** Read-only browse of a shared set — every symbol, before activating it. */
export const listSharedSymbolSetAssetsFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    SetIdSchema.extend({ locale: z.enum(["de", "en"]).optional() }).parse(data),
  )
  .handler(async ({ data }) => {
    const { listSharedSymbolSetAssets } = await import("./symbolCommunity.server");
    return listSharedSymbolSetAssets(data.accessToken, data.setId, data.locale ?? "de");
  });

export const installSharedSymbolSetFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SetIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { installSharedSymbolSet } = await import("./symbolCommunity.server");
    return installSharedSymbolSet(data.accessToken, data.setId);
  });

/** One-tap install: clone into a child-named private copy AND activate it. */
export const installAndActivateSharedSymbolSetFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    SetIdSchema.extend({ locale: z.enum(["de", "en"]).optional() }).parse(data),
  )
  .handler(async ({ data }) => {
    const { installAndActivateSharedSymbolSet } = await import("./symbolCommunity.server");
    return installAndActivateSharedSymbolSet(data.accessToken, data.setId, data.locale ?? "de");
  });




export const previewPublishSymbolSetFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SetIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { previewPublishSymbolSet } = await import("./symbolCommunity.server");
    return previewPublishSymbolSet(data.accessToken, data.setId);
  });

export const publishSymbolSetFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SetIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { publishSymbolSet } = await import("./symbolCommunity.server");
    return publishSymbolSet(data.accessToken, data.setId);
  });

export const unpublishSymbolSetFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SetIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { unpublishSymbolSet } = await import("./symbolCommunity.server");
    return unpublishSymbolSet(data.accessToken, data.setId);
  });

export const reportSymbolSetFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SetIdSchema.extend({ reason: z.string().min(3).max(500) }).parse(data))
  .handler(async ({ data }) => {
    const { reportSymbolSet } = await import("./symbolCommunity.server");
    return reportSymbolSet(data.accessToken, { setId: data.setId, reason: data.reason });
  });

export const listFlaggedSymbolSetsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { listFlaggedSymbolSets } = await import("./symbolCommunity.server");
    return listFlaggedSymbolSets(data.accessToken);
  });

export const moderateSymbolSetFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SetIdSchema.extend({ action: z.enum(["archive", "dismiss"]) }).parse(data))
  .handler(async ({ data }) => {
    const { moderateSymbolSet } = await import("./symbolCommunity.server");
    return moderateSymbolSet(data.accessToken, { setId: data.setId, action: data.action });
  });

export const deleteSymbolSetFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SetIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { deleteSymbolSet } = await import("./symbolCommunity.server");
    return deleteSymbolSet(data.accessToken, data.setId);
  });

export const setSymbolSetOfficialFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SetIdSchema.extend({ official: z.boolean() }).parse(data))
  .handler(async ({ data }) => {
    const { setSymbolSetOfficial } = await import("./symbolCommunity.server");
    return setSymbolSetOfficial(data.accessToken, { setId: data.setId, official: data.official });
  });

export const proposeCanonicalConceptFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      conceptKey: z.string().min(1).max(120),
      label: z.string().min(1).max(120),
      rationale: z.string().max(500).optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { proposeCanonicalConcept } = await import("./symbolCommunity.server");
    return proposeCanonicalConcept(data.accessToken, {
      conceptKey: data.conceptKey,
      label: data.label,
      rationale: data.rationale,
    });
  });

export const listConceptProposalsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { listConceptProposals } = await import("./symbolCommunity.server");
    return listConceptProposals(data.accessToken);
  });

export const resolveConceptProposalFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      requestId: z.string().uuid(),
      action: z.enum(["approve", "reject"]),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { resolveConceptProposal } = await import("./symbolCommunity.server");
    return resolveConceptProposal(data.accessToken, { requestId: data.requestId, action: data.action });
  });

export const setConceptScopeFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      conceptId: z.string().uuid(),
      action: z.enum([
        "make_standard",
        "make_private",
        "propose_standard",
        "request_retire",
        "withdraw_proposal",
      ]),
      rationale: z.string().max(500).optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { setConceptScope } = await import("./conceptScope.server");
    await setConceptScope(data.accessToken, {
      conceptId: data.conceptId,
      action: data.action,
      rationale: data.rationale,
    });
    // Return the full state so both the library and the theme matrix re-render
    // from one authoritative payload.
    const { getAdminSymbolsState } = await import("./adminSymbols.server");
    return getAdminSymbolsState(data.accessToken);
  });

/** Subscribed themes: drop this family's own image so the curated one shows again. */
export const resetSymbolAssetOverrideFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      setId: z.string().uuid(),
      conceptId: z.string().uuid(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { resetSymbolAssetOverride, getAdminSymbolsState } = await import("./adminSymbols.server");
    await resetSymbolAssetOverride(data.accessToken, {
      setId: data.setId,
      conceptId: data.conceptId,
    });
    return getAdminSymbolsState(data.accessToken, data.setId);
  });

/**
 * Founder-only: measure artwork that never stored its pixel size, so the
 * "still small" badge tells the truth. Bounded batch; returns the refreshed state.
 */
export const backfillSymbolAssetDimensionsFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      setId: z.string().uuid(),
      limit: z.number().int().min(1).max(200).optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { backfillSymbolAssetDimensions, getAdminSymbolsState } = await import(
      "./adminSymbols.server"
    );
    const result = await backfillSymbolAssetDimensions(data.accessToken, { limit: data.limit });
    const state = await getAdminSymbolsState(data.accessToken, data.setId);
    return { ...result, state };
  });

/* ── Batch picture generation (keeps running with the page closed) ── */
const BatchSetSchema = AccessTokenSchema.extend({ setId: z.string().uuid() });
const BatchStartSchema = BatchSetSchema.extend({
  modelKey: z.string().max(80).nullable().optional(),
  count: z.number().int().min(1).max(500),
});

export const startAdminSymbolBatch = createServerFn({ method: "POST" })
  .inputValidator((data) => BatchStartSchema.parse(data))
  .handler(async ({ data }) => {
    const { startSymbolBatch } = await import("./symbolBatch.server");
    return startSymbolBatch(data.accessToken, { setId: data.setId, modelKey: data.modelKey ?? null, count: data.count });
  });

export const getAdminSymbolBatchStatus = createServerFn({ method: "POST" })
  .inputValidator((data) => BatchSetSchema.parse(data))
  .handler(async ({ data }) => {
    const { getSymbolBatchStatus } = await import("./symbolBatch.server");
    return getSymbolBatchStatus(data.accessToken, { setId: data.setId });
  });

export const cancelAdminSymbolBatch = createServerFn({ method: "POST" })
  .inputValidator((data) => BatchSetSchema.parse(data))
  .handler(async ({ data }) => {
    const { cancelSymbolBatch } = await import("./symbolBatch.server");
    return cancelSymbolBatch(data.accessToken, { setId: data.setId });
  });

export const driveAdminSymbolBatch = createServerFn({ method: "POST" })
  .inputValidator((data) => BatchSetSchema.parse(data))
  .handler(async ({ data }) => {
    const { driveSymbolBatch } = await import("./symbolBatch.server");
    return driveSymbolBatch(data.accessToken, { setId: data.setId });
  });

export const resumeAdminSymbolBatch = createServerFn({ method: "POST" })
  .inputValidator((data) => BatchSetSchema.parse(data))
  .handler(async ({ data }) => {
    const { resumeSymbolBatch } = await import("./symbolBatch.server");
    return resumeSymbolBatch(data.accessToken, { setId: data.setId });
  });

/* ── Multi-theme generation for one activity ── */
const MultiThemeSchema = AccessTokenSchema.extend({
  conceptId: z.string().uuid(),
  setIds: z.array(z.string().uuid()).min(1).max(30),
});

export const getAdminMultiThemeStatus = createServerFn({ method: "POST" })
  .inputValidator((data) => MultiThemeSchema.parse(data))
  .handler(async ({ data }) => {
    const { getMultiThemeStatus } = await import("./symbolBatch.server");
    return getMultiThemeStatus(data.accessToken, { conceptId: data.conceptId, setIds: data.setIds });
  });

export const startAdminMultiThemeBatch = createServerFn({ method: "POST" })
  .inputValidator((data) => MultiThemeSchema.extend({ modelKey: z.string().max(80).nullable().optional() }).parse(data))
  .handler(async ({ data }) => {
    const { startMultiThemeBatch } = await import("./symbolBatch.server");
    return startMultiThemeBatch(data.accessToken, {
      conceptId: data.conceptId,
      setIds: data.setIds,
      modelKey: data.modelKey ?? null,
    });
  });
