import { aiGatewayFetch, AI_CHAT_URL, AI_IMAGE_URL } from "@/server/aiGateway.server";
import { fetchAllRows, fetchByIds } from "./fetchAllRows";
import { loadDemoStepGuard } from "@/server/demoStepGuard.server";
import { orderFallbackSets } from "@elija-os/core/symbols/fallbackOrder";
import {
  AUTOLOG_STORABLE_KINDS,
  effectiveAutoLogKind,
} from "@elija-os/core/autolog/prompt";
import {
  cleanMicroStepSeconds,
  cleanMicroStepsMode,
  orderedMicroSteps,
  renumberSteps,
} from "@elija-os/core/symbols/microSteps";

import { parseMicroStepSuggestions } from "@elija-os/core/symbols/microStepSuggestion";

import { createHash, randomUUID } from "crypto";

import { resolveEnergyForConcept } from "@elija-os/core/symbols/conceptScope";
import { nextDuplicateLabel } from "@elija-os/core/symbols/duplicateName";
import { uniqueConceptKey } from "@elija-os/core/symbols/conceptKey";
import { initialFocusIcon } from "@elija-os/core/symbols/focusIcon";
import {
  canSubscribeToSet,
  resolveMatrix,
} from "@elija-os/core/symbols/subscriptionResolve";
import { classifyAssetResolution, readAssetDimensions } from "@elija-os/core/symbols/imageResolution";
import { readImageDimensions } from "@elija-os/core/symbols/imageHeader";
import { normalizeSpokenText } from "@elija-os/core/voice/clipKey";

import { countChoiceReach } from "@elija-os/core/kid/childChoice";
import {
  cleanChildChoiceMode,
  type ChildChoiceMode,
} from "@elija-os/core/kid/childChoiceMode";
import { resolveTagIdentities, type TagIdentityRow } from "@elija-os/core/kid/tagIdentity";
import { normalizeCoverMode } from "@elija-os/core/kid/categoryCollage";

import {
  listThumbnailTransform,
  SIGNED_URL_TTL_SECONDS,
} from "@elija-os/core/symbols/thumbnailContract";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { LEGACY_CONCEPT_GLYPHS } from "@/types/elija";
import {
  buildSymbolPrompt as buildSharedSymbolPrompt,
  normalizeRenderStyle,
  type SymbolRenderStyle,
} from "@elija-os/core/symbols/renderStyle";


import { listFamilyLocations } from "./adminLocations.server";
import { recordConceptVoice } from "./voice.server";
import {
  getDeviceActiveSymbols,
  getVerifiedAdminFamily,
} from "./plannerSync.server";
import { IMAGE_PRESETS } from "@elija-os/core/images/compressImage";
import {
  DEMO_MASTER_FAMILY_ID,
  DEMO_SANDBOX_FAMILY_ID,
  ONBOARDING_TEMPLATE_FAMILY_ID,
} from "@/lib/demo/sandboxPolicy";
import { assertSandboxAllowed } from "@/server/demoSandbox.server";
import { assertFishAmount, chargeFishAmount } from "@/server/aiBudget.server";
import { resolveImageModel } from "@elija-os/core/symbols/imageModels";

const SYMBOL_ASSETS_BUCKET = "symbol-assets";
/** Shared demo/template tenants: never the founder's own workshop. */
const SYSTEM_FAMILY_IDS = new Set<string>([
  DEMO_MASTER_FAMILY_ID,
  DEMO_SANDBOX_FAMILY_ID,
  ONBOARDING_TEMPLATE_FAMILY_ID,
]);
/**
 * One limit, one source of truth. The browser compresses with the shared
 * `symbol` preset, so the server must accept exactly what that preset may
 * produce — a lower number here silently rejects every replacement upload
 * (the bug: 300 KB server vs 800 KB client).
 */
export const MAX_SYMBOL_IMAGE_BYTES = IMAGE_PRESETS.symbol.hardMaxBytes;
const MAX_AI_SYMBOL_IMAGE_BYTES = 5 * 1024 * 1024;
// Symbol generation uses GPT Image 2.5 Sunburst: the cheap Gemini flash image
// model produced bald, colourless, washed-out pictograms (PO feedback 2026-11).
const AI_IMAGE_FALLBACK_MODELS = [] as const;
const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

/**
 * Push curated content to the template, the demo master and every provisioned
 * family right now. Never throws: a propagation hiccup must not undo a save the
 * founder just made — the nightly reconciliation picks it up.
 */
async function propagateNowSafely(conceptKey: string | null, reason: string) {
  try {
    const { propagateStandardContentNow } = await import("./standardDistribution.server");
    const result = await propagateStandardContentNow({ reason, conceptKey });
    if (!result.ok) console.error("[propagateNowSafely] warnings", { reason, conceptKey, warnings: result.warnings });
  } catch (error) {
    console.error("[propagateNowSafely] failed", {
      reason,
      conceptKey,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

const ALLOWED_AI_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);

type AiImageBytes = { bytes: Uint8Array; mimeType: string };

function inferMimeFromBytes(bytes: Uint8Array): string | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
}

async function extractAiImageBytes(aiData: any): Promise<AiImageBytes | null> {
  const message = aiData?.choices?.[0]?.message;
  const candidates: Array<{ url?: string; b64?: string; mime?: string }> = [];

  // Standard Lovable gateway shape: message.images[].image_url.url
  const images = Array.isArray(message?.images) ? message.images : [];
  for (const img of images) {
    const url = img?.image_url?.url ?? img?.url;
    if (typeof url === "string") candidates.push({ url });
  }
  // OpenAI-compatible shape: message.content as array of parts
  if (Array.isArray(message?.content)) {
    for (const part of message.content) {
      if (part?.type === "image_url" && typeof part?.image_url?.url === "string") candidates.push({ url: part.image_url.url });
      if (part?.type === "output_image" && typeof part?.image_url?.url === "string") candidates.push({ url: part.image_url.url });
      if (typeof part?.b64_json === "string") candidates.push({ b64: part.b64_json, mime: part?.mime_type ?? "image/png" });
    }
  }
  // Top-level data array (some image APIs)
  const dataArr = Array.isArray(aiData?.data) ? aiData.data : [];
  for (const item of dataArr) {
    if (typeof item?.b64_json === "string") candidates.push({ b64: item.b64_json, mime: "image/png" });
    if (typeof item?.url === "string") candidates.push({ url: item.url });
  }

  for (const cand of candidates) {
    try {
      if (cand.b64) {
        const bytes = Uint8Array.from(Buffer.from(cand.b64.replace(/^data:[^;]+;base64,/, ""), "base64"));
        const mime = ALLOWED_AI_IMAGE_MIMES.has(cand.mime ?? "") ? cand.mime! : inferMimeFromBytes(bytes) ?? "image/png";
        if (bytes.byteLength) return { bytes, mimeType: mime };
      } else if (cand.url) {
        const dataMatch = cand.url.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
        if (dataMatch) {
          const bytes = Uint8Array.from(Buffer.from(dataMatch[2], "base64"));
          if (bytes.byteLength) return { bytes, mimeType: dataMatch[1] };
        } else if (/^https?:\/\//i.test(cand.url)) {
          const res = await fetch(cand.url);
          if (!res.ok) continue;
          const ct = res.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
          const buf = new Uint8Array(await res.arrayBuffer());
          const mime = ALLOWED_AI_IMAGE_MIMES.has(ct) ? ct : inferMimeFromBytes(buf);
          if (mime && buf.byteLength) return { bytes: buf, mimeType: mime };
        }
      }
    } catch (err) {
      console.error("[generateAndSaveSymbolAsset] candidate-decode-failed", { error: err instanceof Error ? err.message : String(err) });
    }
  }
  return null;
}

export async function callAiImageModel(
  model: string,
  finalPrompt: string,
  apiKey: string,
  /** Explicit images-endpoint contract (picker models); omitted = legacy routing. */
  requestFormat?: "openai" | "gemini-chat" | "generate-content",
) {
  const isOpenAiImageModel = requestFormat === "openai" || (!requestFormat && model.startsWith("openai/gpt-image-"));
  const body = isOpenAiImageModel
    ? { model, prompt: finalPrompt, size: "1024x1024", quality: "medium" }
    : requestFormat === "generate-content"
      ? { model, contents: [{ role: "user", parts: [{ text: finalPrompt }] }], generationConfig: { responseModalities: ["TEXT", "IMAGE"] } }
      : requestFormat === "gemini-chat"
        ? { model, messages: [{ role: "user", content: finalPrompt }], modalities: ["image", "text"], image_config: { aspect_ratio: "1:1" } }
        : { model, messages: [{ role: "user", content: finalPrompt }], modalities: ["image", "text"] };
  const aiResponse = await aiGatewayFetch(
    isOpenAiImageModel || requestFormat ? AI_IMAGE_URL : AI_CHAT_URL,
    {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  },
    { familyId: null, purpose: "system" },
  );
  if (!aiResponse.ok) {
    const bodyText = await aiResponse.text().catch(() => "");
    console.error("[generateAndSaveSymbolAsset] ai-gateway-non-2xx", {
      model,
      status: aiResponse.status,
      bodySnippet: bodyText.slice(0, 500),
    });
    return { ok: false as const, status: aiResponse.status };
  }
  const aiData = await aiResponse.json().catch((err) => {
    console.error("[generateAndSaveSymbolAsset] ai-gateway-json-parse-failed", { model, error: err instanceof Error ? err.message : String(err) });
    return null;
  });
  if (!aiData) return { ok: false as const, status: 502 };
  const extracted = await extractAiImageBytes(aiData);
  if (!extracted) {
    const messageKeys = aiData?.choices?.[0]?.message ? Object.keys(aiData.choices[0].message) : [];
    const firstUrlSnippet = (aiData?.choices?.[0]?.message?.images?.[0]?.image_url?.url as string | undefined)?.slice(0, 200);
    console.error("[generateAndSaveSymbolAsset] ai-image-empty-response", { model, messageKeys, firstUrlSnippet });
    return { ok: false as const, status: 502, parsed: true };
  }
  return { ok: true as const, image: extracted };
}

type AppRole = "admin" | "caregiver";

type CognitiveLoad = "easy" | "medium" | "hard";
type EnergyImpact = "charge" | "drain" | "neutral";
type CognitiveLoadInt = 1 | 2 | 3;

/** Epic 2 — Pastel color keys for Admin/Parent view tinting. Kid View MUST strip. */
export type ConceptColor = "blue" | "pink" | "mint" | "peach" | "lavender";
const VALID_CONCEPT_COLORS: ReadonlySet<ConceptColor> = new Set([
  "blue",
  "pink",
  "mint",
  "peach",
  "lavender",
]);
function cleanConceptColor(value: string | null | undefined): ConceptColor | null {
  if (!value) return null;
  return VALID_CONCEPT_COLORS.has(value as ConceptColor) ? (value as ConceptColor) : null;
}

type ConceptInput = {
  label: string;
  conceptKey?: string;
  tags?: string[] | null;
  defaultMinDurationSeconds?: number;
  /** Default estimated block duration in minutes (waterfall pre-fill). */
  defaultEstimatedDurationMinutes?: number | null;
  defaultSafeSpace?: boolean;
  parentConceptId?: string | null;
  activityPrompt?: string | null;
  /** Phase 5 (legacy free-text) — kept as deprecated read/write fallback. */
  location?: string | null;
  cognitiveLoad?: CognitiveLoad | null;
  /** Phase 5 — parent memo (NOT sent to LLM). */
  behaviorNotes?: string | null;
  /** Phase 5.1 — Monotropism data model. */
  locationId?: string | null;
  energyImpact?: EnergyImpact | null;
  energyStepV2?: "charge2" | "charge1" | "neutral" | "drain1" | "drain2" | null;
  afterglowTendency?: "none" | "may" | "often" | null;
  /** Two-axis inputs; `undefined` keeps the stored value (PATCH). */
  startFeel?: "loves" | "easy" | "nudge" | "resists" | "meltdown" | null;
  afterBattery?: "charged" | "recovered" | "same" | "tired" | "empty" | null;
  /** `null` clears a manual afterglow → computed again. */
  afterglowOverride?: "none" | "may" | "often" | null;
  hyperfocusRisk?: boolean;
  requiresTransitionSupport?: boolean;
  cognitiveLoadInt?: CognitiveLoadInt | null;
  /** Epic 2 — Pastel tint shown in Admin/Parent views only. */
  color?: ConceptColor | null;
  /** Spoonfeeding — micro-steps. `stepPosition` is only set on step rows. */
  stepPosition?: number | null;
  microStepsMode?: string | null;
  microStepSeconds?: number | null;
  /** Parent activities only: a full step timer turns the page by itself. */
  microStepsHandsOff?: boolean | null;
  /** Auto-Log: which question the day asks when this activity is ticked off. */
  autologKind?: string | null;
  autologEnabled?: boolean | null;
  childChoiceMode?: ChildChoiceMode | string | null;
  flowChoiceReleased?: boolean | null;
  isBedtime?: boolean | null;
  focusIcon?: string | null;
};


/**
 * `null` means "never decided" and inherits the curated default; `none` is a
 * family's explicit "asks nothing" and beats the default. Anything unknown is
 * treated as "never decided" — never a broken question.
 */
function cleanAutoLogKind(value: string | null | undefined): string | null {
  const cleaned = value?.trim() ?? "";
  return AUTOLOG_STORABLE_KINDS.includes(cleaned) ? cleaned : null;
}

function cleanLocation(value: string | null | undefined) {
  const cleaned = value?.trim();
  if (!cleaned) return null;
  return cleaned.slice(0, 80);
}

function cleanBehaviorNotes(value: string | null | undefined) {
  const cleaned = value?.trim();
  if (!cleaned) return null;
  return cleaned.slice(0, 2000);
}

function cleanCognitiveLoad(value: string | null | undefined): CognitiveLoad | null {
  if (value === "easy" || value === "medium" || value === "hard") return value;
  return null;
}

function cleanEnergyImpact(value: string | null | undefined): EnergyImpact | null {
  if (value === "charge" || value === "drain" || value === "neutral") return value;
  return null;
}

function cleanCognitiveLoadInt(value: number | null | undefined): CognitiveLoadInt | null {
  if (value === 1 || value === 2 || value === 3) return value;
  return null;
}

function intFromCognitiveLoad(load: CognitiveLoad | null): CognitiveLoadInt | null {
  if (load === "easy") return 1;
  if (load === "medium") return 2;
  if (load === "hard") return 3;
  return null;
}

function loadFromInt(value: CognitiveLoadInt | null): CognitiveLoad | null {
  if (value === 1) return "easy";
  if (value === 2) return "medium";
  if (value === 3) return "hard";
  return null;
}

function normalizeTagsInput(tags: string[] | null | undefined): string[] {
  if (!tags || !Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    if (typeof raw !== "string") continue;
    const t = raw.trim().toLowerCase();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out.sort();
}

type SymbolSetInput = {
  name: string;
  description?: string | null;
  licenseNotes?: string | null;
  designPrompt?: string | null;
  /** Vector (drawn AAC symbol) or photo. Decides the default guardrails. */
  designType?: SymbolRenderStyle | null;
  /** Optional per-set override replacing the preset guardrails entirely. */
  hardConstraints?: string | null;

};

type VerifiedSymbolsAdmin = Awaited<ReturnType<typeof getVerifiedAdminFamily>>;

type LinkSymbolAssetInput = {
  setId: string;
  conceptId: string;
  storagePath: string;
  altText: string;
  visualComplexity: number;
  /** Privacy declaration — a personal photo permanently blocks community sharing. */
  contentType?: "ai_based" | "personal_photo";
  metadata?: Record<string, unknown>;
  auditAction?: string;
  auditMetadata?: Record<string, unknown>;
};


function requireAdmin(role: AppRole) {
  if (role !== "admin") throw new Error("admin-role-required");
}

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}

function cleanFileName(name: string) {
  const cleaned = (name || "symbol-image").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 90);
  return cleaned || "symbol-image";
}

function cleanOptionalText(value: string | null | undefined) {
  return value?.trim() || null;
}

/**
 * Thin server wrapper over the shared pure builder. The hard constraints are
 * no longer hardcoded here: they come from the set's render style (vector or
 * photo) or from its own constraint override.
 */
export function buildSymbolPrompt(
  designPrompt: string,
  activityPrompt: string,
  designType?: SymbolRenderStyle | null,
  hardConstraints?: string | null,
) {
  return buildSharedSymbolPrompt({
    designPrompt,
    activityPrompt,
    designType: designType ?? null,
    hardConstraints: hardConstraints ?? null,
  });
}


/**
 * Picks the effective activity prompt for generation:
 * the explicit local override (when present and non-empty) wins over the
 * persisted concept prompt. Pure function — used by the generator handler
 * and unit-tested directly.
 */
export function pickEffectiveActivityPrompt(
  override: string | null | undefined,
  conceptPrompt: string | null | undefined,
): string | null {
  const o = override?.trim();
  if (o) return o;
  const c = conceptPrompt?.trim();
  return c || null;
}

function fallbackGlyph(conceptKey: string) {
  return LEGACY_CONCEPT_GLYPHS.find((symbol) => symbol.conceptId === conceptKey)?.glyph ?? "□";
}

/**
 * Bulk list thumbnail.
 *
 * `LIST_THUMBNAIL_WIDTH` is the size every tile in every list gets. It used to
 * be 256, which is right for a 96 px matrix tile and visibly soft for the
 * parent activity card and the kid view's preview row (both ~300–500 device px
 * on retina). 512 fixes those without a second round-trip per image — the one
 * big surface (active kid card, lightbox) still mints a sharper copy on demand
 * via `useSymbolImageVariant`.
 *
 * The signature lasts an hour, not 15 minutes: a kid view stays open for hours
 * and used to end up holding expired URLs (blank tiles until something
 * remounted).
 */
export async function signSymbolPath(storagePath: string | null | undefined) {
  return signedUrl(storagePath);
}

// Stable signed URLs: re-signing on every load changed each <img src>, so the
// browser cache missed and tiles flashed placeholders on every refresh.
const SIGNED_URL_CACHE = new Map<string, { url: string; until: number }>();
const SIGNED_URL_REUSE_MS = Math.floor(SIGNED_URL_TTL_SECONDS * 1000 * 0.5);

async function signedUrl(storagePath: string | null | undefined) {
  if (!storagePath) return null;
  const hit = SIGNED_URL_CACHE.get(storagePath);
  if (hit && hit.until > Date.now()) return hit.url;
  const url = await createFreshSignedUrl(storagePath);
  if (url) {
    if (SIGNED_URL_CACHE.size > 20000) SIGNED_URL_CACHE.clear();
    SIGNED_URL_CACHE.set(storagePath, { url, until: Date.now() + SIGNED_URL_REUSE_MS });
  }
  return url ?? hit?.url ?? null;
}

async function createFreshSignedUrl(storagePath: string) {
  const { data } = await supabaseAdmin.storage
    .from(SYMBOL_ASSETS_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS, {
      transform: listThumbnailTransform(),
    });
  return data?.signedUrl ?? null;
}

async function logSymbolAudit(
  familyId: string,
  userId: string,
  action: string,
  entityTable: string,
  entityId: string | null,
  before?: Record<string, unknown> | null,
  after?: Record<string, unknown> | null,
  metadata: Record<string, unknown> = {},
) {
  const auditClient = supabaseAdmin as any;
  await auditClient.from("audit_events").insert({
    family_id: familyId,
    actor_user_id: userId,
    action,
    entity_table: entityTable,
    entity_id: entityId,
    before: before ?? null,
    after: after ?? null,
    metadata,
  });
}

async function linkSymbolAsset(admin: VerifiedSymbolsAdmin, input: LinkSymbolAssetInput) {
  const db = supabaseAdmin as any;
  const expectedPrefix = `${admin.familyId}/symbols/${input.setId}/${input.conceptId}/`;
  if (!input.storagePath.startsWith(expectedPrefix)) throw new Error("symbol-path-invalid");

  const { error: retireError } = await db
    .from("symbol_assets")
    .update({ is_deleted: true, updated_by: admin.userId })
    .eq("family_id", admin.familyId)
    .eq("symbol_set_id", input.setId)
    .eq("activity_concept_id", input.conceptId)
    .eq("is_deleted", false);
  if (retireError) {
    console.error("[linkSymbolAsset] retire-failed", {
      message: retireError.message,
      code: (retireError as any).code,
      setId: input.setId,
      conceptId: input.conceptId,
    });
    throw new Error("symbol-asset-retire-failed");
  }

  const { data, error } = await db
    .from("symbol_assets")
    .insert({
      family_id: admin.familyId,
      symbol_set_id: input.setId,
      activity_concept_id: input.conceptId,
      storage_path: input.storagePath,
      alt_text: input.altText.trim() || "Activity symbol",
      visual_complexity: Math.min(5, Math.max(1, input.visualComplexity || 1)),
      content_type: input.contentType ?? "ai_based",
      metadata: input.metadata ?? {},

      created_by: admin.userId,
      updated_by: admin.userId,
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[linkSymbolAsset] insert-failed", {
      message: error?.message,
      code: (error as any)?.code,
      details: (error as any)?.details,
      hint: (error as any)?.hint,
      setId: input.setId,
      conceptId: input.conceptId,
      storagePath: input.storagePath,
    });
    if ((error as any)?.code === "23505") throw new Error("symbol-asset-conflict");
    throw new Error("symbol-asset-create-failed");
  }

  await logSymbolAudit(admin.familyId, admin.userId, input.auditAction ?? "symbol_asset_upserted", "symbol_assets", data.id, null, {
    symbol_set_id: input.setId,
    activity_concept_id: input.conceptId,
    storage_path: input.storagePath,
    ...(input.auditMetadata ?? {}),
  });

  // A curated picture must be visible everywhere within seconds. Official
  // themes are subscribed, so paying families need no copy at all; the template
  // and demo master do, and that is exactly what this publish carries.
  if (admin.isFounder) await propagateNowSafely(null, input.auditAction ?? "symbol_asset_upserted");

  return data.id as string;
}


export async function getAdminSymbolsState(accessToken: string, selectedSetId?: string | null) {
  // Read path — the public demo viewer is allowed here.
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;

  const [
    { data: family },
    { data: concepts },
    { data: sets },
    { data: assets },
    { data: tagSettings },
    locations,
    { data: registryKeys },
    { data: tagStandards },
  ] = await Promise.all([
    db.from("families").select("id, active_symbol_set_id").eq("id", admin.familyId).maybeSingle(),
    fetchAllRows((from, to) =>
      db
        .from("activity_concepts")
        .select(
        "id, concept_key, label, tags, category, default_min_duration_seconds, default_estimated_duration_minutes, default_safe_space, parent_concept_id, activity_prompt, priority, location, cognitive_load, behavior_notes, location_id, energy_impact, energy_delta, energy_step_v2, afterglow_tendency, energy_model_v2_needs_review, hyperfocus_risk, requires_transition_support, cognitive_load_int, color, child_choice_released, child_choice_mode, flow_choice_released, is_bedtime, focus_icon, voice_state, voice_label, step_position, micro_steps_mode, micro_step_seconds, micro_steps_hands_off, autolog_kind, autolog_enabled, autolog_prompt_key, updated_at",
      )
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false)
        .order("label", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    db
      .from("symbol_sets")
      .select(
        "id, name, description, license_notes, design_prompt, design_type, hard_constraints, is_system, visibility, content_type, moderation_state, flag_count, origin_set_id, origin_visibility, installed_at, published_at, updated_at",
      )
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .order("updated_at", { ascending: false }),

    fetchAllRows((from, to) =>
      db
        .from("symbol_assets")
        .select(
          "id, symbol_set_id, activity_concept_id, storage_path, alt_text, visual_complexity, content_type, metadata, updated_at",
        )
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false)
        .order("updated_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to),
    ),


    db
      .from("family_tag_settings")
      .select(
        "tag_name, lucide_icon, cover_symbol_asset_id, display_label, kid_label, kid_cover_path, kid_cover_mode, kid_visible",
      )
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false),
    listFamilyLocations(admin.familyId),
    // Canonical vocabulary — decides whether a row can ever be shared.
    db
      .from("concept_registry")
      .select("concept_key")
      .eq("is_canonical", true)
      .is("retired_at", null),
    // Shared category standards — what a family inherits when it renamed nothing.
    db
      .from("tag_registry")
      .select("tag_name, display_label, kid_label, lucide_icon, kid_cover_path, kid_cover_mode, kid_visible"),
  ]);

  const conceptRows = concepts ?? [];
  const assetRows = assets ?? [];
  const canonicalKeys = new Set<string>(
    ((registryKeys ?? []) as Array<{ concept_key: string }>).map((row) => row.concept_key),
  );
  const activeSymbolSetId = family?.active_symbol_set_id ?? null;
  const matrixSetId = selectedSetId ?? activeSymbolSetId ?? sets?.[0]?.id ?? null;

  const conceptById = new Map<string, any>(conceptRows.map((concept: any) => [concept.id, concept]));
  const assetsBySet = new Map<string, any[]>();
  for (const asset of assetRows) {
    const list = assetsBySet.get(asset.symbol_set_id) ?? [];
    list.push(asset);
    assetsBySet.set(asset.symbol_set_id, list);
  }

  /* ── Subscription, not copy ────────────────────────────────────────────────
   * The active/selected set may belong to another tenant (an official or
   * community theme). We then read the OWNER's artwork live and let the
   * family's own rows in that set act as per-activity overrides, so curated
   * updates arrive without anybody re-installing anything. */
  const ownSetIds = new Set<string>(((sets ?? []) as any[]).map((set: any) => set.id));
  let subscribedSet: any = null;
  let subscribedOwnerAssets: any[] = [];
  let ownerAssetsByConceptKey: Map<string, any> | null = null;
  if (matrixSetId && !ownSetIds.has(matrixSetId)) {
    const { data: foreign } = await db
      .from("symbol_sets")
      .select(
        "id, family_id, name, description, license_notes, design_prompt, design_type, hard_constraints, is_system, visibility, content_type, moderation_state, flag_count, origin_set_id, origin_visibility, installed_at, published_at, updated_at",
      )
      .eq("id", matrixSetId)
      .eq("is_deleted", false)
      .maybeSingle();
    if (
      foreign &&
      canSubscribeToSet(
        {
          setId: foreign.id,
          ownerFamilyId: foreign.family_id,
          visibility: foreign.visibility ?? "private",
          moderationState: foreign.moderation_state,
        },
        admin.familyId,
      )
    ) {
      subscribedSet = foreign;
      const { data: ownerAssets } = await fetchAllRows((from, to) =>
        db
          .from("symbol_assets")
          .select(
            "id, symbol_set_id, activity_concept_id, storage_path, alt_text, visual_complexity, content_type, metadata, updated_at",
          )
          .eq("symbol_set_id", foreign.id)
          .eq("family_id", foreign.family_id)
          .eq("is_deleted", false)
          .order("id", { ascending: true })
          .range(from, to),
      );
      subscribedOwnerAssets = (ownerAssets ?? []) as any[];
      if (subscribedOwnerAssets.length) {
        const { data: ownerConcepts } = await db
          .from("activity_concepts")
          .select("id, concept_key")
          .in(
            "id",
            Array.from(new Set(subscribedOwnerAssets.map((row) => row.activity_concept_id))),
          );
        const keyByOwnerConcept = new Map<string, string>(
          ((ownerConcepts ?? []) as any[]).map((row: any) => [row.id, row.concept_key]),
        );
        ownerAssetsByConceptKey = new Map<string, any>();
        for (const row of subscribedOwnerAssets) {
          const key = keyByOwnerConcept.get(row.activity_concept_id);
          if (key) ownerAssetsByConceptKey.set(key, row);
        }
      } else {
        ownerAssetsByConceptKey = new Map<string, any>();
      }
    }
  }


  // Public demo: micro steps never appear as theme samples and always show Klar.
  const demoStepGuard = await loadDemoStepGuard(admin.familyId);

  const buildSetCard = async (set: any, opts: { owned: boolean }) => {
    const setAssets = opts.owned
      ? assetsBySet.get(set.id) ?? []
      : subscribedOwnerAssets;
    const sampleAssets = demoStepGuard
      ? setAssets.filter((asset: any) => !demoStepGuard.isStepConceptId(asset.activity_concept_id))
      : setAssets;
    const previews = await Promise.all(
      sampleAssets.slice(0, 4).map(async (asset: any) => ({
        id: asset.id,
        conceptId: asset.activity_concept_id,
        label: opts.owned
          ? conceptById.get(asset.activity_concept_id)?.label ?? "Concept"
          : asset.alt_text || "Concept",
        signedUrl: await signedUrl(asset.storage_path),
        storagePath: (asset.storage_path as string) ?? null,
        altText: asset.alt_text,
      })),
    );
    return {
      id: set.id,
      name: set.name,
      description: set.description,
      licenseNotes: set.license_notes,
      designPrompt: set.design_prompt,
      designType: normalizeRenderStyle(set.design_type),
      hardConstraints: set.hard_constraints ?? null,

      isSystem: set.is_system,
      updatedAt: set.updated_at,
      isActive: set.id === activeSymbolSetId,
      coverageCount: new Set(setAssets.map((asset: any) => asset.activity_concept_id)).size,
      previewAssets: previews,
      // Theme Store metadata
      visibility: (set.visibility ?? "private") as "official" | "community" | "private",
      contentType: (set.content_type ?? "ai_based") as "ai_based" | "personal_photo",
      moderationState: (set.moderation_state ?? "clean") as "clean" | "flagged" | "archived",
      flagCount: set.flag_count ?? 0,
      originSetId: set.origin_set_id ?? null,
      /** Immutable provenance snapshot — drives the "ElijaOS Kopie" tag and
       *  the permanent republish block. */
      originVisibility: (set.origin_visibility ?? null) as
        | "official"
        | "community"
        | "private"
        | null,
      installedAt: set.installed_at ?? null,
      publishedAt: set.published_at ?? null,
      hasPersonalPhotos: setAssets.some((asset: any) => asset.content_type === "personal_photo"),
      ownedByMe: opts.owned,
      /** Subscribed theme: curated elsewhere, kept up to date automatically. */
      subscribed: !opts.owned,
      overrideCount: opts.owned
        ? 0
        : (assetsBySet.get(set.id) ?? []).length,
    };
  };

  const symbolSets = [
    ...(await Promise.all((sets ?? []).map((set: any) => buildSetCard(set, { owned: true })))),
    ...(subscribedSet ? [await buildSetCard(subscribedSet, { owned: false })] : []),
  ];

  const ownAssetsByConceptId = new Map<string, any>();
  for (const row of assetRows) {
    if (row.symbol_set_id === matrixSetId) ownAssetsByConceptId.set(row.activity_concept_id, row);
  }
  const resolvedMatrix = resolveMatrix<any>({
    concepts: conceptRows.map((concept: any) => ({
      id: concept.id,
      conceptKey: concept.concept_key,
    })),
    ownAssetsByConceptId,
    ownerAssetsByConceptKey,
  });
  if (demoStepGuard) {
    for (const concept of conceptRows as any[]) {
      if (!concept.parent_concept_id) continue;
      const klar = demoStepGuard.klarAssetByConceptKey.get(concept.concept_key);
      if (klar) resolvedMatrix.set(concept.id, { row: klar, source: "subscribed" });
      else resolvedMatrix.delete(concept.id);
    }
  }

  /*
   * Display-only fallback picture for the activity library and Live surfaces:
   * when the shown theme has no artwork, the same theme ranking as Kid View
   * (own private → Klar) supplies one.
   * Kept OUT of `asset`, so the theme matrix still shows the real gap.
   */
  const fallbackPathByConceptKey = new Map<string, string>();
  const missingKeys = new Set<string>(
    (conceptRows as any[]).filter((c) => !resolvedMatrix.has(c.id)).map((c) => c.concept_key),
  );
  if (missingKeys.size > 0) {
    const { data: candidateSets } = await db
      .from("symbol_sets")
      .select("id, name, family_id, visibility")
      .eq("is_deleted", false)
      .or(`visibility.eq.official,and(visibility.eq.private,family_id.eq.${admin.familyId})`);
    const ordered = orderFallbackSets((candidateSets ?? []) as any[], {
      familyId: admin.familyId,
      activeSetId: matrixSetId,
    });
    for (const set of ordered) {
      if (missingKeys.size === 0) break;
      const { data: setAssets } = await fetchAllRows((from, to) =>
        db
          .from("symbol_assets")
          .select("id, activity_concept_id, storage_path")
          .eq("symbol_set_id", set.id)
          .eq("family_id", set.family_id)
          .eq("is_deleted", false)
          .order("id", { ascending: true })
          .range(from, to),
      );
      const rows = ((setAssets ?? []) as any[]).filter((r) => r.storage_path);
      if (!rows.length) continue;
      const { data: setConcepts } = await fetchByIds(rows.map((r) => r.activity_concept_id), (chunk, from, to) =>
        db.from("activity_concepts").select("id, concept_key").in("id", chunk).order("id", { ascending: true }).range(from, to),
      );
      const keyById = new Map<string, string>(
        ((setConcepts ?? []) as any[]).map((c: any) => [c.id, c.concept_key]),
      );
      for (const r of rows) {
        const key = keyById.get(r.activity_concept_id);
        if (key && missingKeys.has(key)) {
          fallbackPathByConceptKey.set(key, r.storage_path);
          missingKeys.delete(key);
        }
      }
    }
  }

  const matrixAssets = await Promise.all(
    conceptRows.map(async (concept: any) => {
      const resolved = resolvedMatrix.get(concept.id) ?? null;
      const asset = resolved?.row ?? null;
      const fallbackPath = asset ? null : fallbackPathByConceptKey.get(concept.concept_key) ?? null;
      return {
        /** Picture from another theme, display only (never counts as mapped). */
        fallbackSignedUrl: fallbackPath ? await signedUrl(fallbackPath) : null,
        fallbackStoragePath: fallbackPath,
        conceptId: concept.id,
        conceptKey: concept.concept_key,
        label: concept.label,
        tags: Array.isArray(concept.tags) ? (concept.tags as string[]) : [],
        activityPrompt: concept.activity_prompt,
        glyph: fallbackGlyph(concept.concept_key),
        /** Micro-step provenance: which parent activity owns this step. */
        parentConceptId: concept.parent_concept_id ?? null,
        parentLabel: concept.parent_concept_id
          ? conceptById.get(concept.parent_concept_id)?.label ?? null
          : null,
        /** Canonical vocabulary membership — the second reason artwork stays home. */
        isCanonical: canonicalKeys.has(concept.concept_key),
        asset: asset
          ? {
              id: asset.id,
              storagePath: asset.storage_path,
              signedUrl: await signedUrl(asset.storage_path),
              altText: asset.alt_text,
              visualComplexity: asset.visual_complexity,
              updatedAt: asset.updated_at,
              /** Privacy declaration — drives the matrix pill and the publish gate. */
              contentType: (asset.content_type ?? "ai_based") as "ai_based" | "personal_photo",
              /** own | override (mine, inside a subscribed theme) | subscribed (curated). */
              source: resolved?.source ?? "own",
              /** Founder-only badge input: is this still the old 800 px artwork? */
              resolution: classifyAssetResolution(asset.metadata ?? null),
            }
          : null,

      };
    }),
  );


  // Aggregate available tags with usage counts (in-memory; concept lists are small per-family)
  const tagCounts = new Map<string, number>();
  for (const concept of conceptRows) {
    const tags: string[] = Array.isArray(concept.tags) ? concept.tags : [];
    for (const tag of tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  // For each tag, compute the "top" concept by priority desc, then label asc.
  // Used by the icon-only TagFilterBar chips to render a representative glyph.
  type TopForTag = {
    conceptId: string;
    conceptKey: string;
    label: string;
    glyph: string;
    signedUrl: string | null;
    priority: number;
  };
  const matrixByConceptId = new Map<string, (typeof matrixAssets)[number]>();
  for (const m of matrixAssets) matrixByConceptId.set(m.conceptId, m);
  const topByTag = new Map<string, TopForTag>();
  for (const concept of conceptRows) {
    const tags: string[] = Array.isArray(concept.tags) ? concept.tags : [];
    const priority: number = typeof concept.priority === "number" ? concept.priority : 0;
    for (const tag of tags) {
      const matrix = matrixByConceptId.get(concept.id);
      const candidate: TopForTag = {
        conceptId: concept.id,
        conceptKey: concept.concept_key,
        label: concept.label,
        glyph: matrix?.glyph ?? fallbackGlyph(concept.concept_key),
        signedUrl: matrix?.asset?.signedUrl ?? null,
        priority,
      };
      const current = topByTag.get(tag);
      if (
        !current ||
        candidate.priority > current.priority ||
        (candidate.priority === current.priority &&
          candidate.label.localeCompare(current.label) < 0)
      ) {
        topByTag.set(tag, candidate);
      }
    }
  }

  const tagIconMap = new Map<string, string | null>();
  /* Veto & Mitbestimmung — the parent-set category cover for the child's
     choice drawer. Stored as a `symbol_assets` id; the URL comes from the
     already-signed matrix assets so we sign nothing twice. */
  const tagCoverMap = new Map<string, string | null>();
  /** `tag → 'collage' | 'image'` — family value first, shared standard second. */
  const tagCoverModeMap = new Map<string, string | null>();
  const familyTagRows: Record<string, TagIdentityRow> = {};
  for (const row of (tagSettings ?? []) as Array<{
    tag_name: string;
    lucide_icon: string | null;
    cover_symbol_asset_id: string | null;
    display_label: string | null;
    kid_label: string | null;
    kid_cover_path: string | null;
    kid_cover_mode: string | null;
    kid_visible: boolean | null;
  }>) {
    tagIconMap.set(row.tag_name, row.lucide_icon ?? null);
    tagCoverModeMap.set(row.tag_name, row.kid_cover_mode ?? null);
    tagCoverMap.set(row.tag_name, row.cover_symbol_asset_id ?? null);
    familyTagRows[row.tag_name] = {
      displayLabel: row.display_label,
      kidLabel: row.kid_label,
      lucideIcon: row.lucide_icon,
      kidCoverPath: row.kid_cover_path,
      kidVisible: row.kid_visible,
    };
  }
  const registryTagRows: Record<string, TagIdentityRow> = {};
  for (const row of (tagStandards ?? []) as Array<Record<string, any>>) {
    registryTagRows[String(row.tag_name)] = {
      displayLabel: row.display_label,
      kidLabel: row.kid_label,
      lucideIcon: row.lucide_icon,
      kidCoverPath: row.kid_cover_path,
      kidVisible: row.kid_visible,
    };
    if (!tagCoverModeMap.get(String(row.tag_name))) {
      tagCoverModeMap.set(String(row.tag_name), row.kid_cover_mode ?? null);
    }
  }
  const signedUrlByAssetId = new Map<string, string>();
  for (const m of matrixAssets) {
    if (m.asset?.id && m.asset.signedUrl) signedUrlByAssetId.set(m.asset.id, m.asset.signedUrl);
  }

  const tagIdentities = resolveTagIdentities(
    [...tagCounts.keys(), ...Object.keys(familyTagRows), ...Object.keys(registryTagRows)],
    familyTagRows,
    registryTagRows,
  );

  // "X von Y Aktivitäten erreichen dein Kind" — computed from the exact same
  // rules the child's drawer applies, so the parent number can never lie.
  const hiddenTags = Object.values(tagIdentities)
    .filter((identity) => !identity.kidVisible)
    .map((identity) => identity.tag);
  const reachByTag = countChoiceReach(
    conceptRows
      .filter((row: any) => !row.parent_concept_id)
      .map((row: any) => ({
        id: row.id as string,
        conceptKey: row.concept_key as string,
        label: row.label as string,
        tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
        childChoiceReleased:
          typeof row.child_choice_released === "boolean" ? row.child_choice_released : null,
        registryDefault: false,
      })),
    [],
    { hiddenTags },
  );

  const availableTags = Array.from(tagCounts.entries())
    .map(([tag, usageCount]) => {
      const identity = tagIdentities[tag];
      return {
        tag,
        usageCount,
        top: topByTag.get(tag) ?? null,
        lucideIcon: identity?.lucideIcon ?? tagIconMap.get(tag) ?? null,
        coverAssetId: tagCoverMap.get(tag) ?? null,
        coverUrl: signedUrlByAssetId.get(tagCoverMap.get(tag) ?? "") ?? null,
        /* Naming + child-facing state, resolved once (family → standard → tag). */
        parentLabel: identity?.parentLabel ?? tag,
        kidLabel: identity?.kidLabel ?? tag,
        kidCoverPath: identity?.kidCoverPath ?? null,
        kidCoverMode: normalizeCoverMode(tagCoverModeMap.get(tag) ?? null),
        kidCoverUrl: null as string | null,
        kidVisible: identity?.kidVisible ?? true,
        /* Raw family values so the editor can show "inherited" vs "own". */
        ownDisplayLabel: familyTagRows[tag]?.displayLabel ?? null,
        ownKidLabel: familyTagRows[tag]?.kidLabel ?? null,
        kidReach: reachByTag[tag]?.reach ?? 0,
      };
    })
    .sort((a, b) => b.usageCount - a.usageCount || a.tag.localeCompare(b.tag));

  // The chosen/uploaded category picture is a plain Storage object (not a
  // symbol asset), so it needs its own signature for the parent's preview.
  await Promise.all(
    availableTags.map(async (row) => {
      if (!row.kidCoverPath) return;
      const { data } = await supabaseAdmin.storage
        .from(SYMBOL_ASSETS_BUCKET)
        .createSignedUrl(row.kidCoverPath, SIGNED_URL_TTL_SECONDS, {
          transform: listThumbnailTransform(),
        });
      row.kidCoverUrl = data?.signedUrl ?? null;
    }),
  );

  // Theme Store: sets shared by OTHER tenants, plus the founder moderation queue.
  const { getConceptScopeMap } = await import("./conceptScope.server");
  const conceptScopes = await getConceptScopeMap(
    admin.familyId,
    conceptRows.map((concept: any) => concept.concept_key),
  );

  /* Veto & Mitbestimmung — shared defaults + this family's counters. Two
     tiny reads; the parent UI needs both to explain every ranking. */
  const [{ data: choiceRegistry }, { data: choiceStatRows }] = await Promise.all([
    db.from("concept_registry").select("concept_key, default_child_choice, default_child_choice_mode, default_flow_choice, default_autolog_kind"),
    db
      .from("child_choice_stats")
      .select("activity_concept_id, chosen_count, veto_count, last_chosen_at, last_veto_at")
      .eq("family_id", admin.familyId),
  ]);
  const childChoiceDefaults = new Map<string, boolean>(
    ((choiceRegistry ?? []) as any[]).map((row) => [
      row.concept_key as string,
      row.default_child_choice === true,
    ]),
  );
  const childChoiceModeDefaults = new Map<string, ChildChoiceMode>(
    ((choiceRegistry ?? []) as any[]).flatMap((row) => {
      const mode = cleanChildChoiceMode(row.default_child_choice_mode);
      return mode ? [[row.concept_key as string, mode] as const] : [];
    }),
  );
  const flowChoiceDefaults = new Map<string, boolean>(
    ((choiceRegistry ?? []) as any[]).map((row) => [
      row.concept_key as string,
      row.default_flow_choice === true,
    ]),
  );
  /** Curated question per standard activity — inherited unless a family decided. */
  const autoLogDefaults = new Map<string, string | null>(
    ((choiceRegistry ?? []) as any[]).map((row) => [
      row.concept_key as string,
      (row.default_autolog_kind as string | null) ?? null,
    ]),
  );
  // Version arrives with the concept-versioning migration; absent → hidden.
  const conceptVersions = new Map<string, number>();
  {
    const { data: versionRows, error: versionErr } = await db
      .from("activity_concepts")
      .select("id, version")
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false);
    if (!versionErr) {
      for (const row of (versionRows ?? []) as any[]) {
        if (typeof row.version === "number") conceptVersions.set(row.id, row.version);
      }
    }
  }
  const childChoiceStats = new Map<
    string,
    { chosenCount: number; vetoCount: number; lastChosenAt: string | null; lastVetoAt: string | null }
  >(
    ((choiceStatRows ?? []) as any[]).map((row) => [
      row.activity_concept_id as string,
      {
        chosenCount: typeof row.chosen_count === "number" ? row.chosen_count : 0,
        vetoCount: typeof row.veto_count === "number" ? row.veto_count : 0,
        lastChosenAt: (row.last_chosen_at as string | null) ?? null,
        lastVetoAt: (row.last_veto_at as string | null) ?? null,
      },
    ]),
  );

  const { listSharedSymbolSets } = await import("./symbolCommunity.server");
  const communitySets = await listSharedSymbolSets(admin.familyId, {
    includeArchived: Boolean((admin as any).isFounder),
  });

  return {
    ok: true,
    currentUser: {
      role: admin.role,
      isFounder: Boolean((admin as any).isFounder),
      /**
       * Founder tooling (shared-activity proposals, resolution badges) belongs
       * to the founder's OWN tenant only. Working in the demo master or the
       * onboarding template with the same login must look like a normal family.
       */
      isFounderTenant:
        Boolean((admin as any).isFounder) && !SYSTEM_FAMILY_IDS.has(admin.familyId),
    },
    activeSymbolSetId,
    selectedSetId: matrixSetId,
    communitySets,
    /** Standard-vs-own scope per concept key (see conceptScope.ts). */
    conceptScopes,

    concepts: conceptRows.map((concept: any) => ({
      id: concept.id,
      conceptKey: concept.concept_key,
      label: concept.label,
      tags: Array.isArray(concept.tags) ? (concept.tags as string[]) : [],
      activityPrompt: concept.activity_prompt,
      defaultMinDurationSeconds: concept.default_min_duration_seconds,
      defaultEstimatedDurationMinutes:
        typeof concept.default_estimated_duration_minutes === "number"
          ? concept.default_estimated_duration_minutes
          : null,
      defaultSafeSpace: concept.default_safe_space,
      parentConceptId: concept.parent_concept_id,
      priority: typeof concept.priority === "number" ? concept.priority : 0,
      location: typeof concept.location === "string" ? concept.location : null,
      cognitiveLoad: cleanCognitiveLoad(concept.cognitive_load),
      behaviorNotes: typeof concept.behavior_notes === "string" ? concept.behavior_notes : null,
      // Phase 5.1 — Monotropism fields.
      locationId: typeof concept.location_id === "string" ? concept.location_id : null,
      energyImpact: cleanEnergyImpact(concept.energy_impact),
      energyDelta:
        typeof concept.energy_delta === "number" ? concept.energy_delta : null,
      energyStepV2:
        typeof concept.energy_step_v2 === "string" ? concept.energy_step_v2 : null,
      afterglowTendency:
        typeof concept.afterglow_tendency === "string" ? concept.afterglow_tendency : null,
      energyModelV2NeedsReview: concept.energy_model_v2_needs_review === true,
      hyperfocusRisk: !!concept.hyperfocus_risk,
      requiresTransitionSupport: !!concept.requires_transition_support,
      cognitiveLoadInt: cleanCognitiveLoadInt(
        typeof concept.cognitive_load_int === "number" ? concept.cognitive_load_int : null,
      ),
      color: cleanConceptColor(typeof concept.color === "string" ? concept.color : null),
      // "The day asks": which question this activity puts when it is ticked off.
      // The effective value — the family's own decision, otherwise the curated
      // default from the shared vocabulary.
      autologKind: effectiveAutoLogKind(
        typeof concept.autolog_kind === "string" ? concept.autolog_kind : null,
        autoLogDefaults.get(concept.concept_key) ?? null,
      ),
      autologOwnKind: typeof concept.autolog_kind === "string" ? concept.autolog_kind : null,
      autologRegistryDefault: autoLogDefaults.get(concept.concept_key) ?? null,
      autologEnabled: concept.autolog_enabled !== false,
      autologPromptKey:
        typeof concept.autolog_prompt_key === "string" ? concept.autolog_prompt_key : null,
      // Spoonfeeding — a step is an activity with a parent; these three fields
      // are everything the UI needs on top of that.
      stepPosition: typeof concept.step_position === "number" ? concept.step_position : null,
      microStepsMode: cleanMicroStepsMode(concept.micro_steps_mode),
      microStepSeconds: cleanMicroStepSeconds(concept.micro_step_seconds),
      microStepsHandsOff: concept.micro_steps_hands_off === true,
      // Veto & Mitbestimmung — `null` means "inherit the shared-library default".
      childChoiceReleased:
        typeof concept.child_choice_released === "boolean" ? concept.child_choice_released : null,
      registryDefault: childChoiceDefaults.get(concept.concept_key) === true,
      childChoiceMode: cleanChildChoiceMode(concept.child_choice_mode) ?? "flexible",
      registryDefaultMode: childChoiceModeDefaults.get(concept.concept_key) ?? "flexible",
      flowChoiceReleased:
        typeof concept.flow_choice_released === "boolean" ? concept.flow_choice_released : null,
      registryFlowDefault: flowChoiceDefaults.get(concept.concept_key) === true,
      isBedtime: typeof concept.is_bedtime === "boolean" ? concept.is_bedtime : null,
      focusIcon: typeof concept.focus_icon === "string" && concept.focus_icon ? concept.focus_icon : null,
      // Voice: has the bear already recorded this exact wording?
      voiceState:
        concept.voice_state === "ready" || concept.voice_state === "stale"
          ? concept.voice_state
          : ("missing" as const),
      childChoiceStats:
        childChoiceStats.get(concept.id) ??
        { chosenCount: 0, vetoCount: 0, lastChosenAt: null, lastVetoAt: null },
      updatedAt: concept.updated_at,
      version: conceptVersions.get(concept.id) ?? null,
    })),
    symbolSets,
    matrixAssets,
    availableTags,
    locations,
  };
}

/**
 * Phase 5.1 — derive both the new monotropism columns AND the legacy text
 * columns from a single ConceptInput so old views/code keep functioning while
 * we migrate readers over to the new shape.
 */
function buildConceptWriteFields(input: ConceptInput) {
  const legacyLoad = cleanCognitiveLoad(input.cognitiveLoad);
  const explicitInt = cleanCognitiveLoadInt(input.cognitiveLoadInt ?? null);
  const loadInt = explicitInt ?? intFromCognitiveLoad(legacyLoad);
  const derivedLegacyLoad = legacyLoad ?? loadFromInt(loadInt);

  const energyImpact = cleanEnergyImpact(input.energyImpact);
  const locationId = input.locationId ?? null;

  return {
    tags: normalizeTagsInput(input.tags),
    activity_prompt: cleanOptionalText(input.activityPrompt),
    default_min_duration_seconds: input.defaultMinDurationSeconds ?? 0,
    default_estimated_duration_minutes:
      typeof input.defaultEstimatedDurationMinutes === "number" &&
      input.defaultEstimatedDurationMinutes >= 0
        ? Math.min(1440, Math.round(input.defaultEstimatedDurationMinutes))
        : null,
    default_safe_space: input.defaultSafeSpace ?? false,
    parent_concept_id: input.parentConceptId ?? null,
    // Legacy free-text columns — kept in sync but deprecated.
    location: cleanLocation(input.location),
    cognitive_load: derivedLegacyLoad,
    // Parent memo — never sent to LLM in 5.1+.
    behavior_notes: cleanBehaviorNotes(input.behaviorNotes),
    // New Phase 5.1 columns.
    location_id: locationId,
    energy_impact: energyImpact,
    energy_step_v2: input.energyStepV2 ?? undefined,
    afterglow_tendency: input.afterglowTendency ?? undefined,
    hyperfocus_risk: !!input.hyperfocusRisk,
    requires_transition_support: !!input.requiresTransitionSupport,
    cognitive_load_int: loadInt,
    color: cleanConceptColor(input.color),
    step_position:
      typeof input.stepPosition === "number" && input.stepPosition > 0
        ? Math.min(999, Math.round(input.stepPosition))
        : null,
    micro_steps_mode: cleanMicroStepsMode(input.microStepsMode),
    micro_step_seconds: cleanMicroStepSeconds(input.microStepSeconds),
    micro_steps_hands_off: input.microStepsHandsOff === true,
    autolog_kind: cleanAutoLogKind(input.autologKind),
    autolog_enabled: input.autologEnabled === false ? false : true,
    child_choice_mode: cleanChildChoiceMode(input.childChoiceMode) ?? "flexible",
    flow_choice_released:
      typeof input.flowChoiceReleased === "boolean" ? input.flowChoiceReleased : null,
    // PATCH: undefined keeps the stored night-rest mark.
    ...(input.isBedtime === undefined ? {} : { is_bedtime: input.isBedtime }),
    // PATCH: undefined keeps the stored focus symbol; "" / null clears it.
    ...(input.focusIcon === undefined ? {} : { focus_icon: input.focusIcon ? input.focusIcon.trim().slice(0, 40) : null }),
  };
}

export async function createActivityConcept(accessToken: string, input: ConceptInput) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;
  const label = input.label.trim();
  const conceptKey = slugify(input.conceptKey || label);
  if (!label || !conceptKey) throw new Error("concept-invalid");

  const writeFields = buildConceptWriteFields(input);
  // A standard activity only ever SUGGESTS energy. A brand-new family copy with
  // no rating of its own inherits that suggestion; a family value always wins.
  const { data: standard } = await db
    .from("concept_registry")
    .select("default_energy_impact, default_energy_delta, focus_icon")
    .eq("concept_key", conceptKey)
    .eq("is_canonical", true)
    .is("retired_at", null)
    .maybeSingle();
  if (standard) {
    const inherited = resolveEnergyForConcept(
      {
        energyImpact: (writeFields as any).energy_impact ?? null,
        energyDelta: (writeFields as any).energy_delta ?? null,
      },
      {
        energyImpact:
          standard.default_energy_impact === "charge" ||
          standard.default_energy_impact === "drain" ||
          standard.default_energy_impact === "neutral"
            ? standard.default_energy_impact
            : null,
        energyDelta:
          typeof standard.default_energy_delta === "number" ? standard.default_energy_delta : null,
      },
    );
    (writeFields as any).energy_impact = inherited.energyImpact;
    (writeFields as any).energy_delta = inherited.energyDelta;
  }

  const { data, error } = await db
    .from("activity_concepts")
    .insert({
      family_id: admin.familyId,
      concept_key: conceptKey,
      label,
      ...writeFields,
      focus_icon: initialFocusIcon(input.focusIcon, conceptKey, label, standard?.focus_icon),
      created_by: admin.userId,
      updated_by: admin.userId,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("concept-create-failed");
  // Standard vocabulary always gets a voice: the founder's own Kid-View switch
  // must not decide whether every family's copy can speak.
  const voice = await recordConceptVoice(admin.familyId, data.id as string, label, {
    force: admin.isFounder,
  });
  if (voice.state !== "ready") {
    console.error("[createActivityConcept] voice-not-ready", {
      conceptId: data.id,
      conceptKey,
      state: voice.state,
      reason: voice.reason,
      message: voice.message,
    });
  }
  // A micro-step is part of its activity, so it takes that activity's
  // standard/private status instead of defaulting to "own activity".
  const parentId = (writeFields as any).parent_concept_id as string | null;
  if (parentId) {
    const { syncMicroStepScope } = await import("./conceptScope.server");
    await syncMicroStepScope({ familyId: admin.familyId, parentConceptId: parentId });
  }
  // Curated content must be live everywhere within seconds — no extra button,
  // no waiting for the nightly job.
  if (admin.isFounder) await propagateNowSafely(conceptKey, "concept-created");
  const next = await getAdminSymbolsState(accessToken);
  return { ...next, createdConceptId: data.id as string };
}


export async function updateActivityConcept(
  accessToken: string,
  conceptId: string,
  input: ConceptInput,
  options: { propagateToAllFamilies?: boolean } = {},
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;
  const label = input.label.trim();
  // Spoken name BEFORE the write — that is what decides whether the (slow,
  // fish-costing) re-recording is needed at all.
  const { data: before } = await db
    .from("activity_concepts")
    .select("voice_label, concept_key")
    .eq("id", conceptId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  const { error } = await db
    .from("activity_concepts")
    .update({
      label,
      ...buildConceptWriteFields(input),
      updated_by: admin.userId,
    })
    .eq("id", conceptId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);
  if (error) throw new Error("concept-update-failed");
  // A renamed activity needs a new spoken line — the DB trigger already marked
  // it stale, this re-records it right away so the Kid View is never silent.
  // An unchanged name is NOT re-recorded: it costs seconds and fish for nothing.
  const spoken = normalizeSpokenText(label);
  const voiceRecorded = spoken !== normalizeSpokenText(String(before?.voice_label ?? ""));
  let voiceResult: Awaited<ReturnType<typeof recordConceptVoice>> | null = null;
  if (voiceRecorded) {
    voiceResult = await recordConceptVoice(admin.familyId, conceptId, label, {
      force: admin.isFounder,
    });
    if (voiceResult.state !== "ready") {
      console.error("[updateActivityConcept] voice-not-ready", {
        conceptId,
        state: voiceResult.state,
        reason: voiceResult.reason,
        message: voiceResult.message,
      });
    }
  }




  // Founder editing a STANDARD activity: only on an explicit request does the
  // wording travel to every family that has not customised those fields itself.
  // Energy never travels.
  let propagation: { updated: number; skipped: number } | { failed: true } | null = null;
  if ((admin as any).isFounder && options.propagateToAllFamilies) {
    try {
      const { propagateCanonicalConceptEdit } = await import("./conceptScope.server");
      const result = await propagateCanonicalConceptEdit(accessToken, conceptId);
      propagation = result.ok ? { updated: result.updated, skipped: result.skipped } : { failed: true };
    } catch (err) {
      console.error("[updateActivityConcept] propagation-failed", err);
      propagation = { failed: true };
    }
  }

  if ((admin as any).isFounder && options.propagateToAllFamilies && typeof input.flowChoiceReleased === "boolean") {
    await db
      .from("concept_registry")
      .update({ default_flow_choice: input.flowChoiceReleased, updated_at: new Date().toISOString() })
      .eq("concept_key", before?.concept_key);
  }

  // Instant reach: template, demo master and provisioned families see the edit
  // within seconds instead of after the nightly run.
  if (admin.isFounder) {
    await propagateNowSafely((before?.concept_key as string | null) ?? null, "concept-updated");
  }

  const state = await getAdminSymbolsState(accessToken);
  return { ...state, propagation, voiceRecorded, voiceReason: voiceResult?.reason ?? null };

}

/**
 * Suggest micro-steps for one activity — a PROPOSAL only. Nothing is written;
 * the parent edits the list in the drawer and decides what becomes a step.
 * Free of charge: it is text, not a picture and not a voice.
 */
export async function suggestMicroSteps(
  accessToken: string,
  conceptId: string,
): Promise<{ steps: string[] }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;

  const { data: concept } = await db
    .from("activity_concepts")
    .select("label, activity_prompt")
    .eq("id", conceptId)
    .or(`family_id.eq.${admin.familyId},family_id.is.null`)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!concept?.label) throw new Error("concept-not-found");

  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("ai-generation-not-configured");

  const prompt = [
    `Aktivität: ${String(concept.label)}`,
    concept.activity_prompt ? `Beschreibung: ${String(concept.activity_prompt)}` : null,
    "",
    "Zerlege diese Aktivität in 3 bis 6 winzige Schritte für ein autistisches Kind.",
    "Regeln: ein Schritt pro Zeile, keine Nummerierung, maximal 4 Wörter pro Zeile,",
    "konkret und sichtbar (was tut die Hand?), keine Erklärungen, kein Vor- und Nachwort.",
  ]
    .filter(Boolean)
    .join("\n");

  const response = await aiGatewayFetch(AI_CHAT_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [{ role: "user", content: prompt }],
    }),
  }, { familyId: admin.familyId, trigger: "user" });
  if (!response.ok) {
    const status = response.status;
    console.error("[suggestMicroSteps] ai-gateway-non-2xx", { status });
    if (status === 429) throw new Error("ai-generation-rate-limited");
    if (status === 402) throw new Error("ai-generation-credits-required");
    throw new Error("ai-generation-unavailable");
  }
  const data = (await response.json().catch(() => null)) as any;
  const steps = parseMicroStepSuggestions(data?.choices?.[0]?.message?.content);
  if (steps.length === 0) throw new Error("micro-step-suggestion-empty");
  return { steps };
}

/**
 * Copy the picture rows of one concept onto another. Shared by the activity
 * duplicate and its steps, so a clone is never blank.
 */
async function copyConceptAssets(
  db: any,
  familyId: string,
  userId: string,
  sourceConceptId: string,
  targetConceptId: string,
): Promise<number> {
  const { data: assets } = await db
    .from("symbol_assets")
    .select("symbol_set_id, storage_path, alt_text, visual_complexity, content_type, metadata")
    .eq("family_id", familyId)
    .eq("activity_concept_id", sourceConceptId)
    .eq("is_deleted", false);
  const assetRows = (assets ?? []) as Array<Record<string, unknown>>;
  if (assetRows.length === 0) return 0;
  const { error } = await db.from("symbol_assets").insert(
    assetRows.map((a) => ({
      family_id: familyId,
      symbol_set_id: a["symbol_set_id"],
      activity_concept_id: targetConceptId,
      storage_path: a["storage_path"],
      alt_text: a["alt_text"] ?? "Activity symbol",
      visual_complexity: a["visual_complexity"] ?? 1,
      content_type: a["content_type"] ?? "ai_based",
      metadata: a["metadata"] ?? {},
      created_by: userId,
      updated_by: userId,
    })),
  );
  if (error) {
    console.error("[copyConceptAssets] asset-copy-failed", error);
    return 0;
  }
  return assetRows.length;
}

async function copyOfficialArtworkByKey(
  db: any,
  familyId: string,
  userId: string,
  conceptKey: string,
  targetConceptId: string,
): Promise<number> {
  if (!conceptKey) return 0;
  const { data: sameKey } = await db
    .from("activity_concepts")
    .select("id")
    .eq("concept_key", conceptKey)
    .eq("is_deleted", false);
  const ids = ((sameKey ?? []) as any[]).map((r) => r.id);
  if (!ids.length) return 0;
  const { data: sets } = await db
    .from("symbol_sets")
    .select("id, family_id, visibility")
    .eq("is_deleted", false)
    .or(`visibility.eq.official,and(visibility.eq.private,family_id.eq.${familyId})`);
  const setIds = ((sets ?? []) as any[]).map((r) => r.id);
  if (!setIds.length) return 0;
  const { data: assets } = await db
    .from("symbol_assets")
    .select("symbol_set_id, storage_path, alt_text, visual_complexity, content_type, metadata")
    .in("activity_concept_id", ids)
    .in("symbol_set_id", setIds)
    .eq("is_deleted", false);
  const bySet = new Map<string, any>();
  for (const a of (assets ?? []) as any[]) if (a.storage_path && !bySet.has(a.symbol_set_id)) bySet.set(a.symbol_set_id, a);
  if (!bySet.size) return 0;
  const { error } = await db.from("symbol_assets").insert(
    [...bySet.values()].map((a) => ({
      family_id: familyId,
      symbol_set_id: a.symbol_set_id,
      activity_concept_id: targetConceptId,
      storage_path: a.storage_path,
      alt_text: a.alt_text ?? "Activity symbol",
      visual_complexity: a.visual_complexity ?? 1,
      content_type: a.content_type ?? "ai_based",
      metadata: a.metadata ?? {},
      created_by: userId,
      updated_by: userId,
    })),
  );
  if (error) {
    console.error("[copyOfficialArtworkByKey] failed", error);
    return 0;
  }
  return bySet.size;
}

/**
 * Duplicate an activity inside the OWN family.
 *
 * Everything that describes the activity travels (prompt, tags, energy,
  * duration, place, memo, flags, colour and child-choice mode) plus the picture link, so no card is
 * ever blank. Deliberately NOT copied: the standard/community status (a copy
 * starts private), the child's choice release and its statistics, and the voice
 * recording (the name is new, so it is re-recorded on the first save).
 */
export async function duplicateActivityConcept(accessToken: string, conceptId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;

  const { data: source, error: readError } = await db
    .from("activity_concepts")
    .select(
      "label, tags, category, default_min_duration_seconds, default_estimated_duration_minutes, default_safe_space, parent_concept_id, activity_prompt, priority, location, cognitive_load, behavior_notes, location_id, energy_impact, energy_delta, hyperfocus_risk, requires_transition_support, cognitive_load_int, color, child_choice_mode, step_position, micro_steps_mode, micro_step_seconds, micro_steps_hands_off, start_feel, after_battery, afterglow_override, is_bedtime, focus_icon, demand_level, autolog_kind, autolog_enabled, concept_key",
    )
    .eq("id", conceptId)
    .or(`family_id.eq.${admin.familyId},family_id.is.null`)
    .eq("is_deleted", false)
    .maybeSingle();
  if (readError || !source) throw new Error("concept-not-found");

  const { data: existing } = await db
    .from("activity_concepts")
    .select("label, concept_key, parent_concept_id")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);
  const rows = (existing ?? []) as Array<{
    label: string;
    concept_key: string;
    parent_concept_id: string | null;
  }>;
  // Step labels ("Zahnpasta drauf") must never push the numbering of an
  // activity name — only real activities compete for "Name 2".
  const label = nextDuplicateLabel(
    String(source.label ?? ""),
    rows.filter((r) => r.parent_concept_id === null).map((r) => r.label),
  );
  const conceptKey = uniqueConceptKey(label, rows.map((r) => r.concept_key));

  const { data: created, error } = await db
    .from("activity_concepts")
    .insert({
      family_id: admin.familyId,
      concept_key: conceptKey,
      label,
      tags: source.tags ?? [],
      category: source.category ?? null,
      default_min_duration_seconds: source.default_min_duration_seconds ?? 0,
      default_estimated_duration_minutes: source.default_estimated_duration_minutes ?? null,
      default_safe_space: source.default_safe_space ?? false,
      parent_concept_id: source.parent_concept_id ?? null,
      activity_prompt: source.activity_prompt ?? null,
      priority: source.priority ?? null,
      location: source.location ?? null,
      cognitive_load: source.cognitive_load ?? null,
      behavior_notes: source.behavior_notes ?? null,
      location_id: source.location_id ?? null,
      energy_impact: source.energy_impact ?? null,
      energy_delta: source.energy_delta ?? null,
      hyperfocus_risk: source.hyperfocus_risk ?? false,
      requires_transition_support: source.requires_transition_support ?? false,
      cognitive_load_int: source.cognitive_load_int ?? null,
      color: source.color ?? null,
      child_choice_mode: cleanChildChoiceMode(source.child_choice_mode) ?? "flexible",
      step_position: source.step_position ?? null,
      micro_steps_mode: source.micro_steps_mode ?? "off",
      micro_step_seconds: source.micro_step_seconds ?? null,
      micro_steps_hands_off: source.micro_steps_hands_off === true,
      // Two-axis energy answers: the DB trigger derives energy_step_v2 +
      // afterglow_tendency from them, so the copy books exactly like the original.
      start_feel: source.start_feel ?? null,
      after_battery: source.after_battery ?? null,
      afterglow_override: source.afterglow_override ?? null,
      is_bedtime: source.is_bedtime ?? null,
      focus_icon: source.focus_icon ?? null,
      demand_level: source.demand_level ?? null,
      autolog_kind: source.autolog_kind ?? "none",
      autolog_enabled: source.autolog_enabled ?? true,
      created_by: admin.userId,
      updated_by: admin.userId,
    })
    .select("id")
    .single();
  if (error || !created) throw new Error("concept-duplicate-failed");

  // The picture: same prompt, so reuse the original artwork for every set the
  // source appears in. The parent regenerates it once the name really changed.
  const assetsCopied = await copyConceptAssets(
    db,
    admin.familyId,
    admin.userId,
    conceptId,
    created.id as string,
  );
  // Standard activities usually show official-theme artwork found by
  // concept_key; the new key matches nothing, so pin those pictures as own rows.
  const fallbackCopied = assetsCopied > 0
    ? 0
    : await copyOfficialArtworkByKey(db, admin.familyId, admin.userId, String(source.concept_key ?? ""), created.id as string);

  // A clone of an activity with steps must arrive WITH its steps — otherwise
  // the parent gets a hollow shell and has to rebuild the chain by hand.
  const { data: steps } = await db
    .from("activity_concepts")
    .select(
      "id, label, tags, category, default_min_duration_seconds, default_estimated_duration_minutes, default_safe_space, activity_prompt, priority, location, cognitive_load, behavior_notes, location_id, energy_impact, energy_delta, hyperfocus_risk, requires_transition_support, cognitive_load_int, color, child_choice_mode, step_position, micro_step_seconds",
    )
    .or(`family_id.eq.${admin.familyId},family_id.is.null`)
    .eq("parent_concept_id", conceptId)
    .eq("is_deleted", false)
    .order("step_position", { ascending: true });
  const stepRows = (steps ?? []) as Array<Record<string, any>>;
  const takenKeys = rows.map((r) => r.concept_key);
  let stepsCopied = 0;
  for (const [index, step] of stepRows.entries()) {
    const stepKey = uniqueConceptKey(String(step["label"] ?? "step"), takenKeys);
    takenKeys.push(stepKey);
    const { data: stepCreated, error: stepError } = await db
      .from("activity_concepts")
      .insert({
        family_id: admin.familyId,
        concept_key: stepKey,
        label: step["label"],
        tags: step["tags"] ?? [],
        category: step["category"] ?? null,
        default_min_duration_seconds: step["default_min_duration_seconds"] ?? 0,
        default_estimated_duration_minutes: step["default_estimated_duration_minutes"] ?? null,
        default_safe_space: step["default_safe_space"] ?? false,
        parent_concept_id: created.id,
        activity_prompt: step["activity_prompt"] ?? null,
        priority: step["priority"] ?? null,
        location: step["location"] ?? null,
        cognitive_load: step["cognitive_load"] ?? null,
        behavior_notes: step["behavior_notes"] ?? null,
        location_id: step["location_id"] ?? null,
        energy_impact: step["energy_impact"] ?? null,
        energy_delta: step["energy_delta"] ?? null,
        hyperfocus_risk: step["hyperfocus_risk"] ?? false,
        requires_transition_support: step["requires_transition_support"] ?? false,
        cognitive_load_int: step["cognitive_load_int"] ?? null,
        color: step["color"] ?? null,
        child_choice_mode: cleanChildChoiceMode(step["child_choice_mode"]) ?? "flexible",
        step_position: step["step_position"] ?? index + 1,
        micro_steps_mode: "off",
        micro_step_seconds: step["micro_step_seconds"] ?? null,
        created_by: admin.userId,
        updated_by: admin.userId,
      })
      .select("id")
      .single();
    // A failing step must never lose the duplicate itself.
    if (stepError || !stepCreated) {
      console.error("[duplicateActivityConcept] step-copy-failed", stepError);
      continue;
    }
    stepsCopied += 1;
    await copyConceptAssets(
      db,
      admin.familyId,
      admin.userId,
      String(step["id"]),
      stepCreated.id as string,
    );
  }

  // The copy starts private, so its steps must be private too — this call keeps
  // both ends of the rule in one place.
  if (stepsCopied > 0) {
    const { syncMicroStepScope } = await import("./conceptScope.server");
    await syncMicroStepScope({ familyId: admin.familyId, parentConceptId: created.id as string });
  }

  await logSymbolAudit(
    admin.familyId,
    admin.userId,
    "concept.duplicate",
    "activity_concepts",
    created.id as string,
    null,
    { label, concept_key: conceptKey },
    { sourceConceptId: conceptId, assetsCopied, fallbackCopied, stepsCopied },
  );

  const state = await getAdminSymbolsState(accessToken);
  return { ...state, duplicatedConceptId: created.id as string };
}


/**
 * Delete an activity — or a single micro-step.
 *
 * Two invariants that a plain one-row update used to break:
 *  1. An activity's steps are part of the activity, not independent rows. They
 *     are filtered out of every catalog, so a step whose parent is gone would
 *     live on invisibly and travel into snapshots as an orphan.
 *  2. Step positions stay 1..n without holes, so removing the middle step
 *     renumbers its siblings.
 */
export async function removeActivityConcept(accessToken: string, conceptId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;

  const { data: target } = await db
    .from("activity_concepts")
    .select("id, parent_concept_id")
    .eq("id", conceptId)
    .eq("family_id", admin.familyId)
    .maybeSingle();

  const { error } = await db
    .from("activity_concepts")
    .update({ is_deleted: true, updated_by: admin.userId })
    .eq("id", conceptId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("concept-remove-failed");

  const parentId = (target?.parent_concept_id as string | null) ?? null;

  if (parentId === null) {
    // The activity is gone: its steps go with it.
    const { error: childError } = await db
      .from("activity_concepts")
      .update({ is_deleted: true, updated_by: admin.userId })
      .eq("family_id", admin.familyId)
      .eq("parent_concept_id", conceptId)
      .eq("is_deleted", false);
    if (childError) console.error("[removeActivityConcept] step-cascade-failed", childError.message);
  } else {
    // A single step left the chain: close the hole it leaves behind.
    const { data: siblings } = await db
      .from("activity_concepts")
      .select("id, label, step_position, parent_concept_id")
      .eq("family_id", admin.familyId)
      .eq("parent_concept_id", parentId)
      .eq("is_deleted", false);
    const ordered = orderedMicroSteps(
      ((siblings ?? []) as Array<Record<string, any>>).map((row) => ({
        id: row.id as string,
        label: (row.label as string) ?? "",
        parentConceptId: (row.parent_concept_id as string | null) ?? null,
        stepPosition: typeof row.step_position === "number" ? row.step_position : null,
      })),
      parentId,
    );
    for (const row of renumberSteps(ordered)) {
      const before = ((siblings ?? []) as Array<Record<string, any>>).find((s) => s.id === row.id);
      if (before && before.step_position === row.stepPosition) continue;
      const { error: posError } = await db
        .from("activity_concepts")
        .update({ step_position: row.stepPosition, updated_by: admin.userId })
        .eq("id", row.id)
        .eq("family_id", admin.familyId);
      if (posError) console.error("[removeActivityConcept] renumber-failed", posError.message);
    }
  }

  return getAdminSymbolsState(accessToken);
}


export async function createSymbolSet(accessToken: string, input: SymbolSetInput) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;
  const { data, error } = await db
    .from("symbol_sets")
    .insert({
      family_id: admin.familyId,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      license_notes: input.licenseNotes?.trim() || null,
      design_prompt: cleanOptionalText(input.designPrompt),
      design_type: normalizeRenderStyle(input.designType),
      hard_constraints: cleanOptionalText(input.hardConstraints),

      created_by: admin.userId,
      updated_by: admin.userId,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("symbol-set-create-failed");
  return getAdminSymbolsState(accessToken, data.id);
}

export async function updateSymbolSet(accessToken: string, setId: string, input: SymbolSetInput) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;
  const { error } = await db
    .from("symbol_sets")
    .update({
      name: input.name.trim(),
      description: input.description?.trim() || null,
      license_notes: input.licenseNotes?.trim() || null,
      design_prompt: cleanOptionalText(input.designPrompt),
      design_type: normalizeRenderStyle(input.designType),
      hard_constraints: cleanOptionalText(input.hardConstraints),

      updated_by: admin.userId,
    })
    .eq("id", setId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);
  if (error) throw new Error("symbol-set-update-failed");
  return getAdminSymbolsState(accessToken, setId);
}

export async function activateSymbolSet(accessToken: string, setId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  requireAdmin(admin.role as AppRole);
  const db = supabaseAdmin as any;

  const [{ data: family }, { data: nextSet }] = await Promise.all([
    db.from("families").select("id, active_symbol_set_id").eq("id", admin.familyId).maybeSingle(),
    // Subscription model: activating a shared theme points at the ORIGINAL set —
    // no copy, so the family keeps receiving the curator's updates.
    db
      .from("symbol_sets")
      .select("id, name, family_id, visibility, moderation_state")
      .eq("id", setId)
      .eq("is_deleted", false)
      .maybeSingle(),
  ]);
  if (!nextSet?.id) throw new Error("symbol-set-not-found");
  if (
    !canSubscribeToSet(
      {
        setId: nextSet.id,
        ownerFamilyId: nextSet.family_id,
        visibility: nextSet.visibility ?? "private",
        moderationState: nextSet.moderation_state,
      },
      admin.familyId,
    )
  ) {
    throw new Error("symbol-set-not-found");
  }


  const previousSetId = family?.active_symbol_set_id ?? null;
  const { data: previousSet } = previousSetId
    ? await db.from("symbol_sets").select("id, name").eq("id", previousSetId).maybeSingle()
    : { data: null };

  const { error } = await db
    .from("families")
    .update({ active_symbol_set_id: setId, updated_by: admin.userId })
    .eq("id", admin.familyId);
  if (error) throw new Error("symbol-set-activate-failed");

  await logSymbolAudit(
    admin.familyId,
    admin.userId,
    "symbol_set_activated",
    "families",
    admin.familyId,
    { active_symbol_set_id: previousSetId, active_symbol_set_name: previousSet?.name ?? null },
    { active_symbol_set_id: nextSet.id, active_symbol_set_name: nextSet.name },
    { reason: "admin_symbols_activation" },
  );

  const [state, deviceSymbols] = await Promise.all([
    getAdminSymbolsState(accessToken, setId),
    getDeviceActiveSymbols(admin.familyId),
  ]);
  return { ...state, deviceSymbols };
}

export async function createSymbolAssetUpload(
  accessToken: string,
  input: {
    setId: string;
    conceptId: string;
    fileName: string;
    fileSizeBytes: number;
    mimeType: string;
    /** Privacy declaration made in the upload drawer — audited at ticket time. */
    contentType?: "ai_based" | "personal_photo" | null;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!ALLOWED_IMAGE_TYPES.has(input.mimeType)) throw new Error("symbol-image-type-invalid");
  if (input.fileSizeBytes <= 0 || input.fileSizeBytes > MAX_SYMBOL_IMAGE_BYTES) {
    throw new Error("symbol-image-size-invalid");
  }

  // Subscription model: an upload into a subscribed theme becomes a single
  // override row for this activity — the theme itself is never copied.
  const { ensureOverridableSymbolSet } = await import("./symbolCommunity.server");
  const target = await ensureOverridableSymbolSet(admin, input.setId);
  const setId = target.setId;

  const storagePath = `${admin.familyId}/symbols/${setId}/${input.conceptId}/${randomUUID()}-${cleanFileName(input.fileName)}`;
  const { data, error } = await supabaseAdmin.storage
    .from(SYMBOL_ASSETS_BUCKET)
    .createSignedUploadUrl(storagePath, { upsert: false });
  if (error || !data) throw new Error("symbol-upload-url-failed");

  // The declaration is recorded here too, so a dropped field on the save call
  // is auditable instead of silently downgrading the asset to a photo.
  await logSymbolAudit(
    admin.familyId,
    admin.userId,
    "symbol_asset_upload_ticket",
    "symbol_assets",
    null,
    null,
    null,
    {
      symbol_set_id: setId,
      activity_concept_id: input.conceptId,
      storage_path: storagePath,
      content_declaration: input.contentType ?? null,
    },
  );

  return { ok: true, storagePath, token: data.token, setId, didFork: false };
}

/**
 * Upload ticket for a CATEGORY cover picture.
 *
 * Two destinations, because the reach differs:
 *   - a normal family writes into its own folder;
 *   - the founder publishing a shared standard writes into
 *     `standard/tag-covers/…`, which every account may read.
 *
 * The category cover is not an activity image, so it never enters
 * `symbol_assets` — only `family_tag_settings.kid_cover_path` points at it.
 */
export async function createTagCoverUpload(
  accessToken: string,
  input: {
    tagName: string;
    fileName: string;
    fileSizeBytes: number;
    mimeType: string;
    /** Founder-only: put the file where every account can read it. */
    shared?: boolean;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  requireAdmin(admin.role as AppRole);
  if (!ALLOWED_IMAGE_TYPES.has(input.mimeType)) throw new Error("symbol-image-type-invalid");
  if (input.fileSizeBytes <= 0 || input.fileSizeBytes > MAX_SYMBOL_IMAGE_BYTES) {
    throw new Error("symbol-image-size-invalid");
  }
  const tagName = input.tagName.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  if (!tagName) throw new Error("tag-name-invalid");
  const shared = input.shared === true;
  if (shared && !admin.isFounder) throw new Error("tag-standard-founder-required");

  const storagePath = shared
    ? `standard/tag-covers/${tagName}/${randomUUID()}-${cleanFileName(input.fileName)}`
    : `${admin.familyId}/tag-covers/${tagName}/${randomUUID()}-${cleanFileName(input.fileName)}`;
  const { data, error } = await supabaseAdmin.storage
    .from(SYMBOL_ASSETS_BUCKET)
    .createSignedUploadUrl(storagePath, { upsert: false });
  if (error || !data) throw new Error("symbol-upload-url-failed");

  await logSymbolAudit(
    admin.familyId,
    admin.userId,
    "tag_cover_upload_ticket",
    "family_tag_settings",
    null,
    null,
    null,
    { tag_name: tagName, storage_path: storagePath, shared },
  );

  return { ok: true, storagePath, token: data.token };
}



export async function upsertSymbolAsset(
  accessToken: string,
  input: {
    setId: string;
    conceptId: string;
    storagePath: string;
    altText: string;
    visualComplexity: number;
    /** Privacy declaration from the upload drawer; missing/unknown ⇒ personal photo. */
    contentType?: "ai_based" | "personal_photo" | null;
    optimization?: {
      originalSizeBytes?: number;
      optimizedSizeBytes?: number;
      width?: number;
      height?: number;
      mimeType?: string;
    };
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const optimization = input.optimization;

  // The upload ticket already resolved any fork, and the resulting set id is
  // baked into the storage path. Trust the path (it is prefix-checked below)
  // rather than the client-sent setId, so we never fork twice.
  const pathSetId = input.storagePath.split("/")[2] ?? input.setId;
  const { resolveUploadContentType } = await import("@elija-os/core/symbols/publishGate");
  const contentType = resolveUploadContentType(input.contentType ?? null);

  await linkSymbolAsset(admin, {
    ...input,
    setId: pathSetId,
    contentType,
    metadata: {
      source: "manual_upload",
      content_declaration: contentType,
      optimized: Boolean(optimization),
      ...(optimization
        ? {
            optimization_mode: "client_canvas",
            original_size_bytes: optimization.originalSizeBytes,
            optimized_size_bytes: optimization.optimizedSizeBytes,
            optimized_width: optimization.width,
            optimized_height: optimization.height,
            optimized_mime_type: optimization.mimeType,
          }
        : {}),
    },
    auditAction: "symbol_asset_upserted",
    auditMetadata: {
      content_declaration: contentType,
      ...(optimization
        ? {
            optimization_mode: "client_canvas",
            original_size_bytes: optimization.originalSizeBytes,
            optimized_size_bytes: optimization.optimizedSizeBytes,
            optimized_width: optimization.width,
            optimized_height: optimization.height,
            optimized_mime_type: optimization.mimeType,
          }
        : {}),
    },
  });

  // Recalculate the set flag from its live assets. The DB trigger already does
  // this; calling it here keeps the returned state consistent in one round trip.
  await (supabaseAdmin as any).rpc("recalculate_symbol_set_content_type", { _set_id: pathSetId });

  return getAdminSymbolsState(accessToken, pathSetId);
}

/**
 * Retroactive privacy correction. A wrongly declared photo permanently locked
 * the whole set out of the community store; this lets the owner fix a single
 * asset (or every asset in the set) and recalculates the set flag afterwards.
 */
export async function setSymbolAssetsContentType(
  accessToken: string,
  input: {
    setId: string;
    /** Omit to apply to every live asset in the set (bulk "all AI generated"). */
    assetIds?: string[] | null;
    contentType: "ai_based" | "personal_photo";
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;

  // Own sets only — a community copy must be forked before it can be edited.
  const { data: set, error: setError } = await db
    .from("symbol_sets")
    .select("id, family_id")
    .eq("id", input.setId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (setError) throw new Error("symbol-set-load-failed");
  if (!set) throw new Error("symbol-set-not-owned");

  let query = db
    .from("symbol_assets")
    .update({ content_type: input.contentType, updated_by: admin.userId })
    .eq("family_id", admin.familyId)
    .eq("symbol_set_id", input.setId)
    .eq("is_deleted", false);
  if (input.assetIds?.length) query = query.in("id", input.assetIds);

  const { error } = await query;
  if (error) throw new Error("symbol-asset-content-type-failed");

  await db.rpc("recalculate_symbol_set_content_type", { _set_id: input.setId });

  await logSymbolAudit(
    admin.familyId,
    admin.userId,
    "symbol_asset_content_type_corrected",
    "symbol_assets",
    input.assetIds?.length === 1 ? input.assetIds[0]! : null,
    null,
    null,
    {
      symbol_set_id: input.setId,
      content_declaration: input.contentType,
      asset_ids: input.assetIds ?? "all",
    },
  );

  return getAdminSymbolsState(accessToken, input.setId);
}



export async function generateAndSaveSymbolAsset(
  accessToken: string,
  requestedSetId: string,
  conceptId: string,
  options?: { activityPromptOverride?: string | null; modelKey?: string | null },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const setId = await generateSymbolForAdmin(admin, requestedSetId, conceptId, options);
  return getAdminSymbolsState(accessToken, setId);
}

export type VerifiedSymbolAdmin = Awaited<ReturnType<typeof getVerifiedAdminFamily>>;

/** One generation for an already-verified admin (also used by the batch worker). Returns the written set id. */
export async function generateSymbolForAdmin(
  admin: VerifiedSymbolAdmin,
  requestedSetId: string,
  conceptId: string,
  options?: { activityPromptOverride?: string | null; modelKey?: string | null },
): Promise<string> {
  const chosenModel = resolveImageModel(options?.modelKey);
  const db = supabaseAdmin as any;
  // Subscription model: regenerating a symbol inside a subscribed theme writes
  // one override row for this activity; the curator's artwork stays untouched.
  const { ensureOverridableSymbolSet } = await import("./symbolCommunity.server");
  const target = await ensureOverridableSymbolSet(admin, requestedSetId);
  const setId = target.setId;
  const [{ data: set }, { data: concept }] = await Promise.all([

    db
      .from("symbol_sets")
      .select("id, name, design_prompt, design_type, hard_constraints")
      .eq("id", setId)
      .eq("is_deleted", false)
      .maybeSingle(),
    db
      .from("activity_concepts")
      .select("id, label, activity_prompt")
      .eq("id", conceptId)
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .maybeSingle(),
  ]);
  if (!set?.id) throw new Error("symbol-set-not-found");
  if (!concept?.id) throw new Error("concept-not-found");
  // Style prompt is optional: render-style guardrails alone produce a valid prompt.

  const effectiveActivityPrompt = pickEffectiveActivityPrompt(
    options?.activityPromptOverride,
    concept.activity_prompt,
  );
  if (!effectiveActivityPrompt) throw new Error("concept-activity-prompt-required");

  // Premium gate: price of the chosen model, read from the image model catalog.
  // Throws the 402 hibernation Response when the wallet is empty.
  await assertFishAmount(admin.familyId, chosenModel.priceFish);

  const finalPrompt = buildSymbolPrompt(
    set.design_prompt,
    effectiveActivityPrompt,
    set.design_type,
    set.hard_constraints,
  );

  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("ai-generation-not-configured");

  const modelChain = [chosenModel.gatewayModel, ...AI_IMAGE_FALLBACK_MODELS];
  let image: AiImageBytes | null = null;
  let usedModel: string = chosenModel.gatewayModel;
  let lastStatus = 0;
  let parseFailureSeen = false;

  for (const model of modelChain) {
    try {
      const result = await callAiImageModel(model, finalPrompt, apiKey, model === chosenModel.gatewayModel ? chosenModel.requestFormat : undefined);
      if (result.ok) {
        image = result.image;
        usedModel = model;
        break;
      }
      lastStatus = result.status;
      if (result.parsed) parseFailureSeen = true;
      // Only retry with fallback for retryable upstream conditions
      if (result.status !== 429 && result.status !== 402 && result.status < 500 && !result.parsed) {
        break;
      }
    } catch (err) {
      console.error("[generateAndSaveSymbolAsset] ai-gateway-fetch-threw", { model, error: err instanceof Error ? err.message : String(err) });
      lastStatus = 0;
    }
  }

  if (!image) {
    if (lastStatus === 429) throw new Error("ai-generation-rate-limited");
    if (lastStatus === 402) throw new Error("ai-generation-credits-required");
    if (parseFailureSeen) throw new Error("ai-image-empty-response");
    if (lastStatus >= 500 || lastStatus === 0) throw new Error("ai-generation-unavailable");
    throw new Error("ai-generation-failed");
  }

  if (!image.bytes.byteLength || image.bytes.byteLength > MAX_AI_SYMBOL_IMAGE_BYTES) {
    console.error("[generateAndSaveSymbolAsset] ai-image-size-invalid", { byteLength: image.bytes.byteLength, model: usedModel });
    throw new Error("ai-image-size-invalid");
  }

  assertSandboxAllowed(admin.familyId, "storage-upload");
  const mimeType = image.mimeType;
  const extension = mimeType === "image/jpeg" ? "jpg" : mimeType === "image/webp" ? "webp" : "png";
  const storagePath = `${admin.familyId}/symbols/${setId}/${conceptId}/ai-${randomUUID()}.${extension}`;
  const { error: uploadError } = await supabaseAdmin.storage
    .from(SYMBOL_ASSETS_BUCKET)
    .upload(storagePath, image.bytes, { contentType: mimeType, upsert: false });
  if (uploadError) {
    console.error("[generateAndSaveSymbolAsset] symbol-ai-upload-failed", { message: uploadError.message, storagePath });
    throw new Error("symbol-ai-upload-failed");
  }

  const promptHash = createHash("sha256").update(finalPrompt).digest("hex");
  // Record the real pixel size so the founder resolution badge can tell a
  // sharp generation from a legacy small one instead of showing "? px".
  const generatedDims = readImageDimensions(image.bytes);
  const overrideUsed = Boolean(options?.activityPromptOverride?.trim());
  try {
    await linkSymbolAsset(admin, {
      setId,
      conceptId,
      storagePath,
      altText: concept.label,
      visualComplexity: 1,
      metadata: {
        source: "ai_generation",
        model: usedModel,
        original_size_bytes: image.bytes.byteLength,
        ...(generatedDims
          ? { optimized_width: generatedDims.width, optimized_height: generatedDims.height }
          : {}),
        optimized_delivery: "signed_transform_512_v1",
        prompt_builder: {
          design_prompt: set.design_prompt,
          activity_prompt: concept.activity_prompt,
          activity_prompt_override: overrideUsed ? effectiveActivityPrompt : null,
          final_prompt: finalPrompt,
        },
      },
      auditAction: "symbol_asset_generated",
      auditMetadata: {
        model: usedModel,
        primary_model: chosenModel.gatewayModel,
        price_fish: chosenModel.priceFish,
        prompt_hash: promptHash,
        original_size_bytes: image.bytes.byteLength,
        optimization_mode: "ai_original_with_transform_sync",
        design_prompt_snapshot: set.design_prompt,
        activity_prompt_snapshot: concept.activity_prompt,
        activity_prompt_override_used: overrideUsed,
      },
    });
  } catch (err) {
    console.error("[generateAndSaveSymbolAsset] symbol-asset-link-failed", { error: err instanceof Error ? err.message : String(err), storagePath });
    if (err instanceof Error && err.message === "symbol-asset-conflict") throw err;
    throw new Error("symbol-asset-create-failed");
  }

  // Charge ONLY after a fully successful generation + link — the chosen model's price.
  await chargeFishAmount(admin.familyId, "symbol_generation", chosenModel.priceFish, { model: chosenModel.gatewayModel });

  return setId;
}

/* ──────────────────────────────────────────────────────────────────────────
 * History gallery + re-activation
 * ────────────────────────────────────────────────────────────────────────── */

export type SymbolAssetHistoryEntry = {
  id: string;
  storagePath: string;
  signedUrl: string | null;
  altText: string;
  isActive: boolean;
  source: string | null;
  createdAt: string;
  updatedAt: string;
};

export async function listSymbolAssetHistory(
  accessToken: string,
  input: { setId: string; conceptId: string },
): Promise<SymbolAssetHistoryEntry[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;
  const { data, error } = await db
    .from("symbol_assets")
    .select("id, storage_path, alt_text, is_deleted, metadata, created_at, updated_at")
    .eq("family_id", admin.familyId)
    .eq("symbol_set_id", input.setId)
    .eq("activity_concept_id", input.conceptId)
    .order("updated_at", { ascending: false })
    .limit(24);
  if (error) {
    console.error("[listSymbolAssetHistory] query-failed", { message: error.message, setId: input.setId, conceptId: input.conceptId });
    throw new Error("symbol-asset-history-failed");
  }
  const rows = (data ?? []) as Array<{
    id: string;
    storage_path: string;
    alt_text: string | null;
    is_deleted: boolean;
    metadata: Record<string, unknown> | null;
    created_at: string;
    updated_at: string;
  }>;
  return Promise.all(
    rows.map(async (row) => ({
      id: row.id,
      storagePath: row.storage_path,
      signedUrl: await signedUrl(row.storage_path),
      altText: row.alt_text ?? "",
      isActive: !row.is_deleted,
      source: (row.metadata as any)?.source ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
  );
}

/**
 * Pure helper (exported for tests): when listing the parent directory for a
 * given storage path returns no matching entry, the underlying object is gone
 * and we must surface the typed `symbol-asset-storage-missing` error.
 */
export function isStorageMissingError(input: { found: boolean }): boolean {
  return !input.found;
}

async function assertStorageObjectExists(storagePath: string): Promise<void> {
  const lastSlash = storagePath.lastIndexOf("/");
  if (lastSlash <= 0) throw new Error("symbol-asset-storage-missing");
  const parentDir = storagePath.slice(0, lastSlash);
  const fileName = storagePath.slice(lastSlash + 1);
  const { data, error } = await (supabaseAdmin as any).storage
    .from(SYMBOL_ASSETS_BUCKET)
    .list(parentDir, { search: fileName, limit: 1 });
  const found = Array.isArray(data) && data.some((entry: { name: string }) => entry.name === fileName);
  if (isStorageMissingError({ found })) {
    console.error("[reactivateSymbolAsset] storage-missing", { storagePath, listError: error?.message });
    throw new Error("symbol-asset-storage-missing");
  }
}

export async function reactivateSymbolAsset(
  accessToken: string,
  input: { setId: string; conceptId: string; assetId: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;
  const { data: asset, error } = await db
    .from("symbol_assets")
    .select("id, storage_path, alt_text, symbol_set_id, activity_concept_id, family_id, metadata")
    .eq("id", input.assetId)
    .eq("family_id", admin.familyId)
    .eq("symbol_set_id", input.setId)
    .eq("activity_concept_id", input.conceptId)
    .maybeSingle();
  if (error || !asset) {
    console.error("[reactivateSymbolAsset] not-found", { assetId: input.assetId, setId: input.setId, conceptId: input.conceptId });
    throw new Error("symbol-asset-not-found");
  }

  // Storage guard: verify the historical object still exists before retiring
  // the current live row. Prevents a "ghost" active row pointing at a deleted
  // file (would render broken images on every Kid View tablet).
  await assertStorageObjectExists(asset.storage_path);

  await linkSymbolAsset(admin, {
    setId: input.setId,
    conceptId: input.conceptId,
    storagePath: asset.storage_path,
    altText: asset.alt_text ?? "Activity symbol",
    visualComplexity: 1,
    metadata: {
      source: "reactivated_from_history",
      reactivated_from_asset_id: asset.id,
      original_metadata: asset.metadata ?? {},
    },
    auditAction: "symbol_asset_reactivated",
    auditMetadata: {
      reactivated_from_asset_id: asset.id,
      storage_path: asset.storage_path,
    },
  });

  return getAdminSymbolsState(accessToken, input.setId);
}

/**
 * Delete a RETIRED generation from the history strip.
 *
 * The active image is never deletable — a family would be left with a broken
 * symbol on every tablet. The storage object is purged only when no other
 * asset row (own set, fork, or community install) still points at it.
 */
export async function deleteSymbolAssetVersion(
  accessToken: string,
  input: { setId: string; conceptId: string; assetId: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  requireAdmin(admin.role as AppRole);
  const db = supabaseAdmin as any;

  const { data: asset, error } = await db
    .from("symbol_assets")
    .select("id, storage_path, is_deleted")
    .eq("id", input.assetId)
    .eq("family_id", admin.familyId)
    .eq("symbol_set_id", input.setId)
    .eq("activity_concept_id", input.conceptId)
    .maybeSingle();
  if (error || !asset) throw new Error("symbol-asset-not-found");
  if (!asset.is_deleted) throw new Error("symbol-asset-active-delete-blocked");

  const { error: deleteError } = await db
    .from("symbol_assets")
    .delete()
    .eq("id", asset.id)
    .eq("family_id", admin.familyId);
  if (deleteError) {
    console.error("[deleteSymbolAssetVersion] delete-failed", { message: deleteError.message, assetId: asset.id });
    throw new Error("symbol-asset-version-delete-failed");
  }

  // Storage purge only when nothing else references the object.
  const { count } = await db
    .from("symbol_assets")
    .select("id", { count: "exact", head: true })
    .eq("storage_path", asset.storage_path);
  if (!count) {
    const { error: storageError } = await (supabaseAdmin as any).storage
      .from(SYMBOL_ASSETS_BUCKET)
      .remove([asset.storage_path]);
    if (storageError) {
      // Non-fatal: the row is gone, the orphan object is swept by cleanup.
      console.error("[deleteSymbolAssetVersion] storage-purge-failed", {
        message: storageError.message,
        storagePath: asset.storage_path,
      });
    }
  }

  await logSymbolAudit(
    admin.familyId,
    admin.userId,
    "symbol_asset_version_deleted",
    "symbol_assets",
    asset.id,
    null,
    { storage_path: asset.storage_path, purged_storage: !count },
  );

  return getAdminSymbolsState(accessToken, input.setId);
}



/**
 * upsertFamilyTagSetting — PATCH semantics for one category.
 *
 * Every field is optional and `undefined` means "keep what is stored". Writing
 * the whole row from a partial payload once wiped a profile, so this function
 * only ever sends the keys the caller actually named.
 *
 * `applyToAllAccounts` is FOUNDER-only: it additionally writes the shared
 * standard in `tag_registry`, which every family that has not renamed the
 * category itself inherits.
 */
export async function upsertFamilyTagSetting(
  accessToken: string,
  input: {
    tagName: string;
    lucideIcon?: string | null;
    coverSymbolAssetId?: string | null;
    displayLabel?: string | null;
    kidLabel?: string | null;
    kidCoverPath?: string | null;
    kidCoverMode?: "collage" | "image";
    kidVisible?: boolean;
    applyToAllAccounts?: boolean;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  requireAdmin(admin.role as AppRole);
  const db = supabaseAdmin as any;

  const tagName = input.tagName.trim().toLowerCase();
  if (!tagName) throw new Error("tag-name-invalid");

  const text = (value: string | null | undefined) =>
    value === undefined ? undefined : value?.trim() ? value.trim() : null;

  const patch: Record<string, unknown> = {};
  if (input.lucideIcon !== undefined) {
    patch.lucide_icon = input.lucideIcon?.trim() ? input.lucideIcon.trim().toLowerCase() : null;
  }
  // `undefined` leaves the category cover untouched; `null` clears it back to
  // the automatic cover (top-ranked activity image).
  if (input.coverSymbolAssetId !== undefined) {
    patch.cover_symbol_asset_id = input.coverSymbolAssetId ?? null;
  }
  if (input.displayLabel !== undefined) patch.display_label = text(input.displayLabel);
  if (input.kidLabel !== undefined) patch.kid_label = text(input.kidLabel);
  if (input.kidCoverPath !== undefined) patch.kid_cover_path = text(input.kidCoverPath);
  // Collage is the standard; `image` means "paint exactly the picture above".
  if (input.kidCoverMode !== undefined) {
    patch.kid_cover_mode = input.kidCoverMode === "image" ? "image" : "collage";
  }
  if (input.kidVisible !== undefined) patch.kid_visible = input.kidVisible === true;

  const { data: existing } = await db
    .from("family_tag_settings")
    .select("id")
    .eq("family_id", admin.familyId)
    .eq("tag_name", tagName)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await db
      .from("family_tag_settings")
      .update({ ...patch, is_deleted: false, updated_by: admin.userId })
      .eq("id", existing.id)
      .eq("family_id", admin.familyId);
    if (error) throw new Error("tag-setting-update-failed");
  } else {
    const { error } = await db.from("family_tag_settings").insert({
      family_id: admin.familyId,
      tag_name: tagName,
      ...patch,
      created_by: admin.userId,
      updated_by: admin.userId,
    });
    if (error) throw new Error("tag-setting-create-failed");
  }

  if (input.applyToAllAccounts) {
    if (!admin.isFounder) throw new Error("tag-standard-founder-required");
    const standard: Record<string, unknown> = { tag_name: tagName, updated_by: admin.userId };
    if ("lucide_icon" in patch) standard.lucide_icon = patch.lucide_icon;
    if ("display_label" in patch) standard.display_label = patch.display_label;
    if ("kid_label" in patch) standard.kid_label = patch.kid_label;
    if ("kid_cover_path" in patch) standard.kid_cover_path = patch.kid_cover_path;
    if ("kid_cover_mode" in patch) standard.kid_cover_mode = patch.kid_cover_mode;
    if ("kid_visible" in patch) standard.kid_visible = patch.kid_visible;
    standard.updated_at = new Date().toISOString();
    const { error } = await db.from("tag_registry").upsert(standard, { onConflict: "tag_name" });
    if (error) throw new Error("tag-standard-write-failed");
  }

  await logSymbolAudit(
    admin.familyId,
    admin.userId,
    "family_tag_setting_upserted",
    "family_tag_settings",
    null,
    null,
    null,
    { tag_name: tagName, ...patch, shared_standard: input.applyToAllAccounts === true },
  );

  return getAdminSymbolsState(accessToken);
}



/**
 * Reset one image back to the curated original inside a SUBSCRIBED theme.
 *
 * The override is this family's own `symbol_assets` row in someone else's set,
 * so soft-deleting it simply un-shadows the curator's artwork again — nothing
 * of the theme owner's data is touched.
 */
export async function resetSymbolAssetOverride(
  accessToken: string,
  input: { setId: string; conceptId: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  requireAdmin(admin.role as AppRole);
  const db = supabaseAdmin as any;

  const { error } = await db
    .from("symbol_assets")
    .update({ is_deleted: true, updated_at: new Date().toISOString() })
    .eq("family_id", admin.familyId)
    .eq("symbol_set_id", input.setId)
    .eq("activity_concept_id", input.conceptId)
    .eq("is_deleted", false);
  if (error) {
    console.error("[resetSymbolAssetOverride] failed", { message: error.message });
    throw new Error("symbol-override-reset-failed");
  }
  return { ok: true };
}

/**
 * Founder-only: record the real pixel size of artwork that never stored it.
 *
 * The "still 800 px" badge is blind for every image saved before dimensions
 * were tracked (all older AI artwork), so the founder cannot tell what actually
 * needs re-shooting. There is no image library in this runtime, so the size is
 * read straight from each file's header. Runs in bounded batches and PATCHes
 * only the two dimension keys into the existing metadata — nothing else on the
 * row is touched.
 */
export async function backfillSymbolAssetDimensions(
  accessToken: string,
  input?: { limit?: number },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  requireAdmin(admin.role as AppRole);
  if (!(admin as any).isFounder) throw new Error("dimension-backfill-founder-required");
  const limit = Math.min(Math.max(input?.limit ?? 60, 1), 200);
  const db = supabaseAdmin as any;

  const { data: rows, error } = await db
    .from("symbol_assets")
    .select("id, storage_path, metadata")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) {
    console.error("[backfillSymbolAssetDimensions] load-failed", { message: error.message });
    throw new Error("dimension-backfill-load-failed");
  }

  const pending = ((rows ?? []) as Array<{
    id: string;
    storage_path: string | null;
    metadata: Record<string, unknown> | null;
  }>).filter((row) => row.storage_path && !readAssetDimensions(row.metadata));

  let measured = 0;
  let failed = 0;
  for (const row of pending.slice(0, limit)) {
    try {
      const { data: blob } = await supabaseAdmin.storage
        .from(SYMBOL_ASSETS_BUCKET)
        .download(row.storage_path!);
      if (!blob) {
        failed += 1;
        continue;
      }
      const dims = readImageDimensions(new Uint8Array(await blob.arrayBuffer()));
      if (!dims) {
        failed += 1;
        continue;
      }
      const { error: patchError } = await db
        .from("symbol_assets")
        .update({
          metadata: {
            ...(row.metadata ?? {}),
            optimized_width: dims.width,
            optimized_height: dims.height,
            dimensions_source: "header_backfill",
          },
        })
        .eq("id", row.id);
      if (patchError) {
        failed += 1;
        continue;
      }
      measured += 1;
    } catch (cause) {
      failed += 1;
      console.error("[backfillSymbolAssetDimensions] asset-failed", {
        assetId: row.id,
        message: cause instanceof Error ? cause.message : String(cause),
      });
    }
  }

  return { measured, failed, remaining: Math.max(pending.length - measured, 0) };
}

/**
 * Repair one silent activity — the tappable "Stimme fehlt" fix.
 *
 * Founder curation always forces the recording: the founder's own Kid-View
 * voice switch (which was OFF and is exactly why 19 standard activities stayed
 * silent) must never decide whether standard vocabulary can speak.
 */
export async function recordConceptVoiceNow(accessToken: string, conceptId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  // A public-demo visitor must never spend voice credits.
  assertSandboxAllowed(admin.familyId, "ai-spend");

  const db = supabaseAdmin as any;
  const { data: concept } = await db
    .from("activity_concepts")
    .select("id, label, concept_key")
    .eq("id", conceptId)
    .or(`family_id.eq.${admin.familyId},family_id.is.null`)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!concept?.label) throw new Error("concept-not-found");

  const result = await recordConceptVoice(admin.familyId, conceptId, concept.label as string, {
    force: admin.isFounder,
  });
  if (admin.isFounder && result.state === "ready") {
    await propagateNowSafely((concept.concept_key as string | null) ?? null, "voice-recorded");
  }
  return {
    state: result.state,
    reason: result.reason ?? null,
    message: result.message ?? null,
  };
}

/** Catch-up run: record every activity that has no usable voice yet. */
export async function recordMissingConceptVoices(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSandboxAllowed(admin.familyId, "ai-spend");

  const db = supabaseAdmin as any;
  const { data: rows } = await db
    .from("activity_concepts")
    .select("id, label")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .neq("voice_state", "ready")
    .limit(300);

  let recorded = 0;
  let failed = 0;
  const reasons: string[] = [];
  for (const row of (rows ?? []) as any[]) {
    if (!row?.label) continue;
    const result = await recordConceptVoice(admin.familyId, row.id as string, row.label as string, {
      force: admin.isFounder,
    });
    if (result.state === "ready") recorded += 1;
    else {
      failed += 1;
      if (result.reason && !reasons.includes(result.reason)) reasons.push(result.reason);
    }
  }
  if (admin.isFounder && recorded > 0) await propagateNowSafely(null, "voice-backfill");
  return { recorded, failed, reasons };
}
