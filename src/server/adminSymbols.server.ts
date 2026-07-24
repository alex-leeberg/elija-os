import { createHash, randomUUID } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { LEGACY_CONCEPT_GLYPHS } from "@/types/elija";

import { listFamilyLocations } from "./adminLocations.server";
import { getDeviceActiveSymbols, getVerifiedAdminFamily } from "./plannerSync.server";

const SYMBOL_ASSETS_BUCKET = "symbol-assets";
const MAX_SYMBOL_IMAGE_BYTES = 300 * 1024;
const MAX_AI_SYMBOL_IMAGE_BYTES = 5 * 1024 * 1024;
// Agentic Heart Overhaul D — symbol generation locked to gemini-2.5-flash-image
// (the cheapest image model that still produces usable concept thumbnails).
const AI_IMAGE_MODEL = "google/gemini-2.5-flash-image";
const AI_IMAGE_FALLBACK_MODELS = [] as const;
const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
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

async function callAiImageModel(model: string, finalPrompt: string, apiKey: string) {
  const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: finalPrompt }],
      modalities: ["image", "text"],
    }),
  });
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
  hyperfocusRisk?: boolean;
  requiresTransitionSupport?: boolean;
  cognitiveLoadInt?: CognitiveLoadInt | null;
  /** Epic 2 — Pastel tint shown in Admin/Parent views only. */
  color?: ConceptColor | null;
};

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
};

type VerifiedSymbolsAdmin = Awaited<ReturnType<typeof getVerifiedAdminFamily>>;

type LinkSymbolAssetInput = {
  setId: string;
  conceptId: string;
  storagePath: string;
  altText: string;
  visualComplexity: number;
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

export function buildSymbolPrompt(designPrompt: string, activityPrompt: string) {
  return `${designPrompt.trim()}\n\nActivity concept: ${activityPrompt.trim()}\n\nHard constraints: single AAC-style symbol, no text, no letters, no watermark, centered object, clean background, child-safe, low visual clutter, square composition suitable for 512x512 display.`.slice(0, 3500);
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

async function signedUrl(storagePath: string | null | undefined) {
  if (!storagePath) return null;
  const { data } = await supabaseAdmin.storage.from(SYMBOL_ASSETS_BUCKET).createSignedUrl(storagePath, 15 * 60, {
    transform: { width: 256, height: 256, resize: "contain", quality: 70 },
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

  return data.id as string;
}

export async function getAdminSymbolsState(accessToken: string, selectedSetId?: string | null) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;

  const [
    { data: family },
    { data: concepts },
    { data: sets },
    { data: assets },
    { data: tagSettings },
    locations,
  ] = await Promise.all([
    db.from("families").select("id, active_symbol_set_id").eq("id", admin.familyId).maybeSingle(),
    db
      .from("activity_concepts")
      .select(
        "id, concept_key, label, tags, category, default_min_duration_seconds, default_estimated_duration_minutes, default_safe_space, parent_concept_id, activity_prompt, priority, location, cognitive_load, behavior_notes, location_id, energy_impact, hyperfocus_risk, requires_transition_support, cognitive_load_int, color, updated_at",
      )
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .order("label", { ascending: true }),
    db
      .from("symbol_sets")
      .select("id, name, description, license_notes, design_prompt, is_system, updated_at")
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .order("updated_at", { ascending: false }),
    db
      .from("symbol_assets")
      .select("id, symbol_set_id, activity_concept_id, storage_path, alt_text, visual_complexity, updated_at")
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .order("updated_at", { ascending: false }),
    db
      .from("family_tag_settings")
      .select("tag_name, lucide_icon")
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false),
    listFamilyLocations(admin.familyId),
  ]);

  const conceptRows = concepts ?? [];
  const assetRows = assets ?? [];
  const activeSymbolSetId = family?.active_symbol_set_id ?? null;
  const matrixSetId = selectedSetId ?? activeSymbolSetId ?? sets?.[0]?.id ?? null;

  const conceptById = new Map<string, any>(conceptRows.map((concept: any) => [concept.id, concept]));
  const assetsBySet = new Map<string, any[]>();
  for (const asset of assetRows) {
    const list = assetsBySet.get(asset.symbol_set_id) ?? [];
    list.push(asset);
    assetsBySet.set(asset.symbol_set_id, list);
  }

  const symbolSets = await Promise.all(
    (sets ?? []).map(async (set: any) => {
      const setAssets = assetsBySet.get(set.id) ?? [];
      const previews = await Promise.all(
        setAssets.slice(0, 4).map(async (asset) => ({
          id: asset.id,
          conceptId: asset.activity_concept_id,
          label: conceptById.get(asset.activity_concept_id)?.label ?? "Concept",
          signedUrl: await signedUrl(asset.storage_path),
          altText: asset.alt_text,
        })),
      );
      return {
        id: set.id,
        name: set.name,
        description: set.description,
        licenseNotes: set.license_notes,
        designPrompt: set.design_prompt,
        isSystem: set.is_system,
        updatedAt: set.updated_at,
        isActive: set.id === activeSymbolSetId,
        coverageCount: new Set(setAssets.map((asset) => asset.activity_concept_id)).size,
        previewAssets: previews,
      };
    }),
  );

  const matrixAssets = await Promise.all(
    conceptRows.map(async (concept: any) => {
      const asset = assetRows.find(
        (row: any) => row.symbol_set_id === matrixSetId && row.activity_concept_id === concept.id,
      );
      return {
        conceptId: concept.id,
        conceptKey: concept.concept_key,
        label: concept.label,
        tags: Array.isArray(concept.tags) ? (concept.tags as string[]) : [],
        activityPrompt: concept.activity_prompt,
        glyph: fallbackGlyph(concept.concept_key),
        asset: asset
          ? {
              id: asset.id,
              storagePath: asset.storage_path,
              signedUrl: await signedUrl(asset.storage_path),
              altText: asset.alt_text,
              visualComplexity: asset.visual_complexity,
              updatedAt: asset.updated_at,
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
  for (const row of (tagSettings ?? []) as Array<{ tag_name: string; lucide_icon: string | null }>) {
    tagIconMap.set(row.tag_name, row.lucide_icon ?? null);
  }

  const availableTags = Array.from(tagCounts.entries())
    .map(([tag, usageCount]) => ({
      tag,
      usageCount,
      top: topByTag.get(tag) ?? null,
      lucideIcon: tagIconMap.get(tag) ?? null,
    }))
    .sort((a, b) => b.usageCount - a.usageCount || a.tag.localeCompare(b.tag));

  return {
    ok: true,
    currentUser: { role: admin.role },
    activeSymbolSetId,
    selectedSetId: matrixSetId,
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
      hyperfocusRisk: !!concept.hyperfocus_risk,
      requiresTransitionSupport: !!concept.requires_transition_support,
      cognitiveLoadInt: cleanCognitiveLoadInt(
        typeof concept.cognitive_load_int === "number" ? concept.cognitive_load_int : null,
      ),
      color: cleanConceptColor(typeof concept.color === "string" ? concept.color : null),
      updatedAt: concept.updated_at,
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
    hyperfocus_risk: !!input.hyperfocusRisk,
    requires_transition_support: !!input.requiresTransitionSupport,
    cognitive_load_int: loadInt,
    color: cleanConceptColor(input.color),
  };
}

export async function createActivityConcept(accessToken: string, input: ConceptInput) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;
  const label = input.label.trim();
  const conceptKey = slugify(input.conceptKey || label);
  if (!label || !conceptKey) throw new Error("concept-invalid");

  const { data, error } = await db
    .from("activity_concepts")
    .insert({
      family_id: admin.familyId,
      concept_key: conceptKey,
      label,
      ...buildConceptWriteFields(input),
      created_by: admin.userId,
      updated_by: admin.userId,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("concept-create-failed");
  return getAdminSymbolsState(accessToken);
}

export async function updateActivityConcept(accessToken: string, conceptId: string, input: ConceptInput) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;
  const { error } = await db
    .from("activity_concepts")
    .update({
      label: input.label.trim(),
      ...buildConceptWriteFields(input),
      updated_by: admin.userId,
    })
    .eq("id", conceptId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);
  if (error) throw new Error("concept-update-failed");
  return getAdminSymbolsState(accessToken);
}

export async function removeActivityConcept(accessToken: string, conceptId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;
  const { error } = await db
    .from("activity_concepts")
    .update({ is_deleted: true, updated_by: admin.userId })
    .eq("id", conceptId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("concept-remove-failed");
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
    db.from("symbol_sets").select("id, name").eq("id", setId).eq("family_id", admin.familyId).eq("is_deleted", false).maybeSingle(),
  ]);
  if (!nextSet?.id) throw new Error("symbol-set-not-found");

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
  input: { setId: string; conceptId: string; fileName: string; fileSizeBytes: number; mimeType: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!ALLOWED_IMAGE_TYPES.has(input.mimeType)) throw new Error("symbol-image-type-invalid");
  if (input.fileSizeBytes <= 0 || input.fileSizeBytes > MAX_SYMBOL_IMAGE_BYTES) {
    throw new Error("symbol-image-size-invalid");
  }

  const storagePath = `${admin.familyId}/symbols/${input.setId}/${input.conceptId}/${randomUUID()}-${cleanFileName(input.fileName)}`;
  const { data, error } = await supabaseAdmin.storage
    .from(SYMBOL_ASSETS_BUCKET)
    .createSignedUploadUrl(storagePath, { upsert: false });
  if (error || !data) throw new Error("symbol-upload-url-failed");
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
  await linkSymbolAsset(admin, {
    ...input,
    metadata: {
      source: "manual_upload",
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
    auditMetadata: optimization
      ? {
          optimization_mode: "client_canvas",
          original_size_bytes: optimization.originalSizeBytes,
          optimized_size_bytes: optimization.optimizedSizeBytes,
          optimized_width: optimization.width,
          optimized_height: optimization.height,
          optimized_mime_type: optimization.mimeType,
        }
      : undefined,
  });

  return getAdminSymbolsState(accessToken, input.setId);
}

export async function generateAndSaveSymbolAsset(
  accessToken: string,
  setId: string,
  conceptId: string,
  options?: { activityPromptOverride?: string | null },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;
  const [{ data: set }, { data: concept }] = await Promise.all([
    db
      .from("symbol_sets")
      .select("id, name, design_prompt")
      .eq("id", setId)
      .eq("family_id", admin.familyId)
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
  if (!cleanOptionalText(set.design_prompt)) throw new Error("symbol-set-design-prompt-required");

  const effectiveActivityPrompt = pickEffectiveActivityPrompt(
    options?.activityPromptOverride,
    concept.activity_prompt,
  );
  if (!effectiveActivityPrompt) throw new Error("concept-activity-prompt-required");

  const finalPrompt = buildSymbolPrompt(set.design_prompt, effectiveActivityPrompt);
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("ai-generation-not-configured");

  const modelChain = [AI_IMAGE_MODEL, ...AI_IMAGE_FALLBACK_MODELS];
  let image: AiImageBytes | null = null;
  let usedModel = AI_IMAGE_MODEL;
  let lastStatus = 0;
  let parseFailureSeen = false;

  for (const model of modelChain) {
    try {
      const result = await callAiImageModel(model, finalPrompt, apiKey);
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
        primary_model: AI_IMAGE_MODEL,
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

  return getAdminSymbolsState(accessToken, setId);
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

export async function upsertFamilyTagSetting(
  accessToken: string,
  input: { tagName: string; lucideIcon: string | null },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  requireAdmin(admin.role as AppRole);
  const db = supabaseAdmin as any;

  const tagName = input.tagName.trim().toLowerCase();
  if (!tagName) throw new Error("tag-name-invalid");
  const lucideIcon = input.lucideIcon?.trim() ? input.lucideIcon.trim().toLowerCase() : null;

  const { data: existing } = await db
    .from("family_tag_settings")
    .select("id")
    .eq("family_id", admin.familyId)
    .eq("tag_name", tagName)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await db
      .from("family_tag_settings")
      .update({ lucide_icon: lucideIcon, is_deleted: false, updated_by: admin.userId })
      .eq("id", existing.id)
      .eq("family_id", admin.familyId);
    if (error) throw new Error("tag-setting-update-failed");
  } else {
    const { error } = await db
      .from("family_tag_settings")
      .insert({
        family_id: admin.familyId,
        tag_name: tagName,
        lucide_icon: lucideIcon,
        created_by: admin.userId,
        updated_by: admin.userId,
      });
    if (error) throw new Error("tag-setting-create-failed");
  }

  await logSymbolAudit(
    admin.familyId,
    admin.userId,
    "family_tag_setting_upserted",
    "family_tag_settings",
    null,
    null,
    null,
    { tag_name: tagName, lucide_icon: lucideIcon },
  );

  return getAdminSymbolsState(accessToken);
}
