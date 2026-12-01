import { fetchAllRows, fetchByIds } from "./fetchAllRows";
/**
 * symbolCommunity.server.ts — the Theme Store: shared catalog, fork-on-edit,
 * publishing, reporting and founder moderation.
 *
 * Design invariants:
 *   - ZERO DUPLICATION. A fork copies ROWS, never storage objects. Both rows
 *     point at the same `storage_path`; only a regeneration writes new bytes
 *     (under the forking family's own prefix).
 *   - FORK ON EDIT. `symbol_assets` is family-scoped, so any write against a
 *     set owned by another family must be redirected to a private fork first.
 *   - PROJECTION, NOT COPY. Publishing never exports tenant concept labels;
 *     only assets whose `concept_key` is in `concept_registry` are visible to
 *     other tenants (see `publishProjection.ts`).
 */

import { loadDemoStepGuard } from "@/server/demoStepGuard.server";
import { needsFork, forkName, installedSetName } from "@elija-os/core/symbols/forkDecision";
import { canSubscribeToSet } from "@elija-os/core/symbols/subscriptionResolve";
import { childFirstName } from "@elija-os/core/tenant/childName";
import { evaluatePublishGate, type PublishGateReason } from "@elija-os/core/symbols/publishGate";
import { projectSetForCommunity } from "@elija-os/core/symbols/publishProjection";
import {
  listThumbnailTransform,
  SIGNED_URL_TTL_SECONDS,
} from "@elija-os/core/symbols/thumbnailContract";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

const SYMBOL_ASSETS_BUCKET = "symbol-assets";

export type SetVisibility = "official" | "community" | "private";
export type SymbolContentType = "ai_based" | "personal_photo";
export type ModerationState = "clean" | "flagged" | "archived";

type Db = any;
const db = () => supabaseAdmin as Db;

/** Same list-thumbnail contract as the admin state (512 px, 1 h signature). */
async function signedPreviewUrl(storagePath: string | null | undefined) {
  if (!storagePath) return null;
  const { data } = await supabaseAdmin.storage
    .from(SYMBOL_ASSETS_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS, {
      transform: listThumbnailTransform(),
    });
  return data?.signedUrl ?? null;
}

export type CommunitySetCard = {
  id: string;
  name: string;
  description: string | null;
  designPrompt: string | null;
  /** Render style so the store can badge photo themes before installing. */
  designType: "vector" | "photo";
  visibility: SetVisibility;
  contentType: SymbolContentType;
  moderationState: ModerationState;
  flagCount: number;
  coverageCount: number;
  updatedAt: string;
  ownedByMe: false;
  previewAssets: Array<{
    id: string;
    signedUrl: string | null;
    /** Raw object key — lets the lightbox mint a sharp copy on demand. */
    storagePath: string | null;
    altText: string;
    /** Canonical registry label — never the owner family's own concept label. */
    label: string | null;
  }>;
};

/**
 * Catalog of sets shared by OTHER tenants. Read with the admin client, but the
 * WHERE clause reproduces the "Shared symbol sets are readable" policy exactly.
 */
export async function listSharedSymbolSets(
  callerFamilyId: string,
  options?: { includeArchived?: boolean; locale?: "de" | "en" },
): Promise<CommunitySetCard[]> {
  const locale = options?.locale ?? "de";
  let query = db()
    .from("symbol_sets")
    .select(
      "id, family_id, name, description, design_prompt, design_type, visibility, content_type, moderation_state, flag_count, updated_at",
    )
    .in("visibility", ["official", "community"])
    .neq("family_id", callerFamilyId)
    .eq("is_deleted", false)
    .order("flag_count", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(120);
  if (!options?.includeArchived) query = query.neq("moderation_state", "archived");

  const { data, error } = await query;
  if (error) {
    console.error("[listSharedSymbolSets] query-failed", { message: error.message });
    return [];
  }
  const sets = (data ?? []) as any[];
  if (!sets.length) return [];

  const { data: assets } = await fetchAllRows((from, to) =>
    db()
      .from("symbol_assets")
      .select("id, symbol_set_id, activity_concept_id, storage_path, alt_text, content_type")
      .in(
        "symbol_set_id",
        sets.map((s) => s.id),
      )
      .eq("is_deleted", false)
      .order("id", { ascending: true })
      .range(from, to),
  );

  const demoStepGuard = await loadDemoStepGuard(callerFamilyId);
  const bySet = new Map<string, any[]>();
  for (const asset of (assets ?? []) as any[]) {
    // Public demo: micro steps are never theme store samples.
    if (demoStepGuard?.isStepConceptId(asset.activity_concept_id)) continue;
    const list = bySet.get(asset.symbol_set_id) ?? [];
    list.push(asset);
    bySet.set(asset.symbol_set_id, list);
  }

  // Preview captions: canonical registry labels only, same privacy rule as the
  // full browse drawer — the owner family's own concept labels never leave.
  const previewConceptIds = Array.from(
    new Set(
      sets.flatMap((set) =>
        (bySet.get(set.id) ?? []).slice(0, 4).map((a: any) => a.activity_concept_id as string),
      ),
    ),
  );
  const [{ data: previewConcepts }, { data: registry }] = previewConceptIds.length
    ? await Promise.all([
        db().from("activity_concepts").select("id, concept_key").in("id", previewConceptIds),
        db()
          .from("concept_registry")
          .select("concept_key, label_de, label_en")
          .eq("is_canonical", true)
          .is("retired_at", null),
      ])
    : [{ data: [] as any[] }, { data: [] as any[] }];

  const keyByConceptId = new Map<string, string>(
    ((previewConcepts ?? []) as any[]).map((c) => [c.id as string, c.concept_key as string]),
  );
  const labelByKey = new Map<string, string>(
    ((registry ?? []) as any[]).map((r) => [
      r.concept_key as string,
      (locale === "en" ? r.label_en : r.label_de) || (r.concept_key as string),
    ]),
  );

  return Promise.all(
    sets.map(async (set) => {
      const own = bySet.get(set.id) ?? [];
      const previews = await Promise.all(
        own.slice(0, 4).map(async (asset) => {
          const label = labelByKey.get(keyByConceptId.get(asset.activity_concept_id) ?? "") ?? null;
          return {
            id: asset.id as string,
            signedUrl: await signedPreviewUrl(asset.storage_path),
            storagePath: (asset.storage_path as string) ?? null,
            altText: (asset.alt_text as string) || label || "",
            label,
          };
        }),
      );
      return {
        id: set.id,
        name: set.name,
        description: set.description ?? null,
        designPrompt: set.design_prompt ?? null,
        visibility: set.visibility as SetVisibility,
        contentType: set.content_type as SymbolContentType,
        moderationState: set.moderation_state as ModerationState,
        designType: (set.design_type === "photo" ? "photo" : "vector") as "vector" | "photo",
        flagCount: set.flag_count ?? 0,
        coverageCount: new Set(own.map((a) => a.activity_concept_id)).size,
        updatedAt: set.updated_at,
        ownedByMe: false as const,
        previewAssets: previews,
      };
    }),
  );
}

export type SharedSetAsset = {
  conceptId: string;
  label: string;
  signedUrl: string | null;
  /** Raw object key — lets the lightbox mint a sharp copy on demand. */
  storagePath: string | null;
  altText: string;
};

/**
 * Every symbol of a SHARED set, so a parent can browse the whole thing before
 * activating it. Same visibility guard as the catalog listing, and labels come
 * from `concept_registry` (never the owner family's own concept labels), so
 * browsing can never leak tenant vocabulary.
 */
export async function listSharedSymbolSetAssets(
  accessToken: string,
  setId: string,
  locale: "de" | "en" = "de",
): Promise<SharedSetAsset[]> {
  const caller = await getVerifiedAdminFamily(accessToken);
  // Public demo: micro steps never appear while browsing a theme.
  const demoStepGuard = await loadDemoStepGuard(caller.familyId);

  const { data: set } = await db()
    .from("symbol_sets")
    .select("id, family_id, visibility, moderation_state")
    .eq("id", setId)
    .eq("is_deleted", false)
    .in("visibility", ["official", "community"])
    .neq("moderation_state", "archived")
    .maybeSingle();
  if (!set) return [];

  const { data: assets } = await fetchAllRows((from, to) =>
    db()
      .from("symbol_assets")
      .select("id, activity_concept_id, storage_path, alt_text, content_type")
      .eq("symbol_set_id", setId)
      .eq("family_id", set.family_id)
      .eq("is_deleted", false)
      .order("id", { ascending: true })
      .range(from, to),
  );

  const assetRows = (assets ?? []) as any[];
  if (!assetRows.length) return [];

  const [{ data: concepts }, { data: registry }] = await Promise.all([
    fetchByIds(assetRows.map((a) => a.activity_concept_id), (chunk, from, to) =>
      db().from("activity_concepts").select("id, concept_key").in("id", chunk).order("id", { ascending: true }).range(from, to),
    ),
    db()
      .from("concept_registry")
      .select("concept_key, label_de, label_en")
      .eq("is_canonical", true)
      .is("retired_at", null),
  ]);

  const keyById = new Map<string, string>(
    ((concepts ?? []) as any[]).map((c) => [c.id, c.concept_key as string]),
  );
  const labelByKey = new Map<string, string>(
    ((registry ?? []) as any[]).map((r) => [
      r.concept_key as string,
      (locale === "en" ? r.label_en : r.label_de) || (r.concept_key as string),
    ]),
  );

  const tiles = await Promise.all(
    assetRows.map(async (asset) => {
      const conceptKey = keyById.get(asset.activity_concept_id) ?? "";
      const label = labelByKey.get(conceptKey);
      // Non-canonical artwork is never projected to other tenants.
      if (!label) return null;
      if (demoStepGuard?.isStepConceptId(asset.activity_concept_id)) return null;
      return {
        conceptId: asset.activity_concept_id as string,
        label,
        signedUrl: await signedPreviewUrl(asset.storage_path),
        storagePath: ((asset.storage_path as string | null) ?? null) as string | null,
        altText: asset.alt_text ?? label,
      };
    }),
  );

  return tiles
    .filter((tile): tile is SharedSetAsset => tile !== null)
    .sort((a, b) => a.label.localeCompare(b.label));
}

/* ──────────────────────────────────────────────────────────────────────────
 * Override on edit (subscription model) + legacy fork on edit
 * ────────────────────────────────────────────────────────────────────────── */

export type ForkResult = { forkedSetId: string; didFork: boolean; mappedAssets: number };

/**
 * Subscription model: editing one image inside a SUBSCRIBED theme writes a
 * single override row in that same set under the caller's `family_id` — the
 * whole set is never copied, so every other image keeps receiving the
 * curator's updates. Returns the set id the write targets (always the
 * original) and whether the caller owns it.
 *
 * Throws when the set is not reachable for this tenant at all.
 */
export async function ensureOverridableSymbolSet(
  admin: { familyId: string; userId: string },
  setId: string,
): Promise<{ setId: string; owned: boolean }> {
  const { data: set } = await db()
    .from("symbol_sets")
    .select("id, family_id, visibility, moderation_state")
    .eq("id", setId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!set) throw new Error("symbol-set-not-found");
  if (
    !canSubscribeToSet(
      {
        setId: set.id,
        ownerFamilyId: set.family_id,
        visibility: set.visibility ?? "private",
        moderationState: set.moderation_state,
      },
      admin.familyId,
    )
  ) {
    throw new Error("symbol-set-not-found");
  }
  return { setId: set.id, owned: set.family_id === admin.familyId };
}

/**
 * Guarantees the caller owns the set they are about to write to. Returns the
 * set id the write should target — the original when they already own it, a
 * fresh private fork otherwise.
 */
export async function ensureWritableSymbolSet(
  admin: { familyId: string; userId: string },
  setId: string,
  opts: { name?: string; markInstalled?: boolean } = {},
): Promise<ForkResult> {
  const { data: set, error } = await db()
    .from("symbol_sets")
    .select(
      "id, family_id, name, description, license_notes, design_prompt, design_type, hard_constraints, visibility, content_type",
    )

    .eq("id", setId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (error || !set) throw new Error("symbol-set-not-found");

  if (
    !needsFork({
      setFamilyId: set.family_id,
      callerFamilyId: admin.familyId,
      visibility: set.visibility,
    })
  ) {
    return { forkedSetId: setId, didFork: false, mappedAssets: 0 };
  }

  // Only shared sets are reachable cross-tenant at all.
  if (set.visibility === "private") throw new Error("symbol-set-not-found");

  const { data: fork, error: forkError } = await db()
    .from("symbol_sets")
    .insert({
      family_id: admin.familyId,
      name: opts.name?.trim() || forkName(set.name),
      description: set.description ?? null,
      license_notes: set.license_notes ?? null,
      design_prompt: set.design_prompt ?? null,
      design_type: set.design_type ?? "vector",
      hard_constraints: set.hard_constraints ?? null,

      visibility: "private",
      content_type: set.content_type ?? "ai_based",
      origin_set_id: set.id,
      // Immutable provenance snapshot: the origin can later be unpublished or
      // archived, and that must never unlock republishing of this derivative.
      origin_visibility: set.visibility,
      installed_at: opts.markInstalled ? new Date().toISOString() : null,
      created_by: admin.userId,
      updated_by: admin.userId,
    })
    .select("id")
    .single();

  if (forkError || !fork) {
    console.error("[ensureWritableSymbolSet] fork-insert-failed", {
      message: forkError?.message,
      setId,
    });
    throw new Error("symbol-set-fork-failed");
  }

  const mappedAssets = await cloneAssetRows(admin, set.id, fork.id);

  await db()
    .from("audit_events")
    .insert({
      family_id: admin.familyId,
      actor_user_id: admin.userId,
      action: "symbol_set_forked",
      entity_table: "symbol_sets",
      entity_id: fork.id,
      before: null,
      after: { origin_set_id: set.id, name: forkName(set.name) },
      metadata: { mapped_assets: mappedAssets, reason: "fork_on_edit" },
    });

  return { forkedSetId: fork.id, didFork: true, mappedAssets };
}

/**
 * Copies asset ROWS from a foreign set into the caller's fork, re-binding each
 * one to the caller's own `activity_concepts` row via `concept_key`. Storage
 * paths are shared verbatim — no bytes are duplicated.
 */
async function cloneAssetRows(
  admin: { familyId: string; userId: string },
  sourceSetId: string,
  targetSetId: string,
): Promise<number> {
  const [{ data: sourceAssets }, { data: myConcepts }] = await Promise.all([
    fetchAllRows((from, to) =>
      db()
        .from("symbol_assets")
        .select(
          "id, activity_concept_id, storage_path, alt_text, visual_complexity, metadata, content_type",
        )
        .eq("symbol_set_id", sourceSetId)
        .eq("is_deleted", false)
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      db()
        .from("activity_concepts")
        .select("id, concept_key")
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false)
        .order("id", { ascending: true })
        .range(from, to),
    ),
  ]);

  const rows = (sourceAssets ?? []) as any[];
  if (!rows.length) return 0;

  const { data: sourceConcepts } = await fetchByIds(rows.map((r) => r.activity_concept_id), (chunk, from, to) =>
    db().from("activity_concepts").select("id, concept_key").in("id", chunk).order("id", { ascending: true }).range(from, to),
  );

  const keyBySourceConcept = new Map<string, string>(
    ((sourceConcepts ?? []) as any[]).map((c) => [c.id, c.concept_key]),
  );
  const myConceptByKey = new Map<string, string>(
    ((myConcepts ?? []) as any[]).map((c) => [c.concept_key, c.id]),
  );

  const inserts = rows
    .map((row) => {
      const key = keyBySourceConcept.get(row.activity_concept_id);
      const targetConceptId = key ? myConceptByKey.get(key) : undefined;
      if (!targetConceptId) return null;
      return {
        family_id: admin.familyId,
        symbol_set_id: targetSetId,
        activity_concept_id: targetConceptId,
        storage_path: row.storage_path,
        alt_text: row.alt_text ?? "Activity symbol",
        visual_complexity: row.visual_complexity ?? 1,
        content_type: row.content_type ?? "ai_based",
        metadata: {
          ...(row.metadata ?? {}),
          source: "forked_from_shared_set",
          forked_from_asset_id: row.id,
        },
        created_by: admin.userId,
        updated_by: admin.userId,
      };
    })
    .filter(Boolean);

  if (!inserts.length) return 0;
  const { error } = await db().from("symbol_assets").insert(inserts);
  if (error) {
    console.error("[cloneAssetRows] insert-failed", {
      message: error.message,
      sourceSetId,
      targetSetId,
    });
    throw new Error("symbol-set-fork-failed");
  }
  return inserts.length;
}

/** Explicit "Install a copy" action from the store — same machinery as a fork. */
export async function installSharedSymbolSet(accessToken: string, setId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  return ensureWritableSymbolSet(admin, setId);
}

export type InstallResult = {
  installedSetId: string;
  /** True when an earlier install of the same origin was reused. */
  reused: boolean;
  /** True when this call changed the family's active theme. */
  activated: boolean;
  mappedAssets: number;
  name: string;
};

/**
 * One-tap install from the Theme Store: clone the foreign set into a private,
 * child-named copy AND make it the family's active theme in the same call.
 *
 * Idempotent by `(family_id, origin_set_id)` — tapping Install twice reuses
 * the existing copy and simply re-activates it instead of littering the
 * tenant with duplicates. If activation fails, the fresh clone is soft-deleted
 * so a retry starts clean.
 */
export async function installAndActivateSharedSymbolSet(
  accessToken: string,
  setId: string,
  locale: "de" | "en" = "de",
): Promise<InstallResult> {
  const admin = await getVerifiedAdminFamily(accessToken);

  const { data: source } = await db()
    .from("symbol_sets")
    .select("id, family_id, name, visibility, moderation_state")
    .eq("id", setId)
    .eq("is_deleted", false)
    .in("visibility", ["official", "community"])
    .neq("moderation_state", "archived")
    .maybeSingle();
  if (!source) throw new Error("symbol-set-not-found");
  if (source.family_id === admin.familyId) throw new Error("symbol-set-already-owned");

  const [{ data: existing }, { data: child }, { data: family }] = await Promise.all([
    db()
      .from("symbol_sets")
      .select("id, name")
      .eq("family_id", admin.familyId)
      .eq("origin_set_id", source.id)
      .eq("is_deleted", false)
      .order("created_at", { ascending: true })
      .limit(1),
    db()
      .from("child_profiles")
      .select("display_name")
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .maybeSingle(),
    db().from("families").select("id, active_symbol_set_id").eq("id", admin.familyId).maybeSingle(),
  ]);

  const reusedRow = (existing ?? [])[0] ?? null;
  let installedSetId = reusedRow?.id as string | undefined;
  let name = (reusedRow?.name as string | undefined) ?? "";
  let mappedAssets = 0;

  if (!installedSetId) {
    name = installedSetName(
      source.name,
      childFirstName((child as any)?.display_name ?? null),
      locale,
    );
    const fork = await ensureWritableSymbolSet(admin, source.id, { name, markInstalled: true });
    installedSetId = fork.forkedSetId;
    mappedAssets = fork.mappedAssets;
  }

  const alreadyActive = family?.active_symbol_set_id === installedSetId;
  if (!alreadyActive) {
    const { error } = await db()
      .from("families")
      .update({ active_symbol_set_id: installedSetId, updated_by: admin.userId })
      .eq("id", admin.familyId);
    if (error) {
      if (!reusedRow) {
        // Roll the clone back so a retry cannot accumulate orphans.
        await db()
          .from("symbol_sets")
          .update({ is_deleted: true, deleted_at: new Date().toISOString() })
          .eq("id", installedSetId);
      }
      throw new Error("symbol-set-activate-failed");
    }
  }

  await db()
    .from("audit_events")
    .insert({
      family_id: admin.familyId,
      actor_user_id: admin.userId,
      action: "symbol_set_installed",
      entity_table: "symbol_sets",
      entity_id: installedSetId,
      before: { active_symbol_set_id: family?.active_symbol_set_id ?? null },
      after: { active_symbol_set_id: installedSetId, name },
      metadata: {
        origin_set_id: source.id,
        origin_visibility: source.visibility,
        reused: Boolean(reusedRow),
        mapped_assets: mappedAssets,
      },
    });

  return {
    installedSetId: installedSetId!,
    reused: Boolean(reusedRow),
    activated: !alreadyActive,
    mappedAssets,
    name,
  };
}

/* ──────────────────────────────────────────────────────────────────────────
 * Publish / unpublish
 * ────────────────────────────────────────────────────────────────────────── */

export type PublishPreview = {
  canPublish: boolean;
  reason: PublishGateReason | null;
  shareableCount: number;
  personalPhotoCount: number;
  withheld: Array<{
    conceptKey: string;
    label: string;
    reason: "not-canonical" | "personal-photo" | "retired";
  }>;
};

async function loadPublishContext(admin: { familyId: string; isFounder?: boolean }, setId: string) {
  const { data: set } = await db()
    .from("symbol_sets")
    .select("id, family_id, name, visibility, moderation_state, design_type, origin_visibility")
    .eq("id", setId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!set) throw new Error("symbol-set-not-found");

  const [{ data: assets }, { data: registry }, { data: retiredRegistry }] = await Promise.all([
    fetchAllRows((from, to) =>
      db()
        .from("symbol_assets")
        .select("id, activity_concept_id, storage_path, alt_text, content_type")
        .eq("symbol_set_id", setId)
        .eq("family_id", set.family_id)
        .eq("is_deleted", false)
        .order("id", { ascending: true })
        .range(from, to),
    ),
    db()
      .from("concept_registry")
      .select("concept_key")
      .eq("is_canonical", true)
      .is("retired_at", null),
    db().from("concept_registry").select("concept_key").not("retired_at", "is", null),
  ]);

  const assetRows = (assets ?? []) as any[];
  const { data: concepts } = assetRows.length
    ? await fetchByIds(assetRows.map((a) => a.activity_concept_id), (chunk, from, to) =>
        db().from("activity_concepts").select("id, concept_key, label").in("id", chunk).order("id", { ascending: true }).range(from, to),
      )
    : { data: [] as any[] };

  const conceptById = new Map<string, any>(((concepts ?? []) as any[]).map((c) => [c.id, c]));
  const projection = projectSetForCommunity(
    assetRows.map((row) => ({
      assetId: row.id,
      conceptKey: conceptById.get(row.activity_concept_id)?.concept_key ?? "",
      label: conceptById.get(row.activity_concept_id)?.label ?? "",
      storagePath: row.storage_path,
      altText: row.alt_text ?? "",
      contentType: (row.content_type ?? "ai_based") as SymbolContentType,
    })),
    ((registry ?? []) as any[]).map((r) => r.concept_key),
    ((retiredRegistry ?? []) as any[]).map((r) => r.concept_key),
  );

  const isCurator = admin.isFounder === true;
  const gate = evaluatePublishGate({
    isOwner: set.family_id === admin.familyId,
    visibility: set.visibility,
    moderationState: set.moderation_state,
    personalPhotoCount: projection.withheld.filter((w) => w.reason === "personal-photo").length,
    shareableCount: projection.shared.length,
    designType: (set as any).design_type ?? "vector",
    originVisibility: (set as any).origin_visibility ?? null,
    isCurator,
  });

  return { set, projection, gate, isCurator };
}

/** Read-only preview so the Drawer can explain WHY publishing is blocked. */
export async function previewPublishSymbolSet(
  accessToken: string,
  setId: string,
): Promise<PublishPreview> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { projection, gate } = await loadPublishContext(admin, setId);
  return {
    canPublish: gate.ok,
    reason: gate.ok ? null : gate.reason,
    shareableCount: projection.shared.length,
    personalPhotoCount: projection.withheld.filter((w) => w.reason === "personal-photo").length,
    withheld: projection.withheld.map((w) => ({
      conceptKey: w.conceptKey,
      label: w.label,
      reason: w.reason,
    })),
  };
}

export async function publishSymbolSet(accessToken: string, setId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { set, projection, gate, isCurator } = await loadPublishContext(admin, setId);
  if (!gate.ok) throw new Error(`symbol-set-publish-blocked:${gate.reason}`);

  // The curator mints the official tier; everybody else publishes to community.
  const nextVisibility: SetVisibility = isCurator ? "official" : "community";

  const { error } = await db()
    .from("symbol_sets")
    .update({
      visibility: nextVisibility,
      published_at: new Date().toISOString(),
      updated_by: admin.userId,
    })
    .eq("id", setId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("symbol-set-publish-failed");

  await db()
    .from("audit_events")
    .insert({
      family_id: admin.familyId,
      actor_user_id: admin.userId,
      action: "symbol_set_published",
      entity_table: "symbol_sets",
      entity_id: setId,
      before: { visibility: set.visibility },
      after: { visibility: nextVisibility },
      metadata: {
        shared_count: projection.shared.length,
        withheld_count: projection.withheld.length,
        curator: isCurator,
      },
    });

  return {
    ok: true,
    sharedCount: projection.shared.length,
    withheldCount: projection.withheld.length,
  };
}

export async function unpublishSymbolSet(accessToken: string, setId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data: set } = await db()
    .from("symbol_sets")
    .select("id, family_id, visibility")
    .eq("id", setId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!set) throw new Error("symbol-set-not-found");
  if (set.visibility === "official") throw new Error("symbol-set-official-locked");

  const { error } = await db()
    .from("symbol_sets")
    .update({ visibility: "private", published_at: null, updated_by: admin.userId })
    .eq("id", setId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("symbol-set-unpublish-failed");

  await db()
    .from("audit_events")
    .insert({
      family_id: admin.familyId,
      actor_user_id: admin.userId,
      action: "symbol_set_unpublished",
      entity_table: "symbol_sets",
      entity_id: setId,
      before: { visibility: set.visibility },
      after: { visibility: "private" },
      metadata: {},
    });

  return { ok: true };
}

/* ──────────────────────────────────────────────────────────────────────────
 * Reporting + founder moderation
 * ────────────────────────────────────────────────────────────────────────── */

export async function reportSymbolSet(
  accessToken: string,
  input: { setId: string; reason: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const reason = input.reason.trim();
  if (reason.length < 3) throw new Error("report-reason-too-short");

  const { data: set } = await db()
    .from("symbol_sets")
    .select("id, family_id, visibility, moderation_state")
    .eq("id", input.setId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!set) throw new Error("symbol-set-not-found");
  if (set.visibility === "private") throw new Error("symbol-set-not-reportable");
  if (set.family_id === admin.familyId) throw new Error("symbol-set-own-set");

  const { error } = await db()
    .from("symbol_set_reports")
    .insert({
      symbol_set_id: input.setId,
      reporter_family_id: admin.familyId,
      reporter_user_id: admin.userId,
      reason: reason.slice(0, 500),
    });
  if (error) {
    console.error("[reportSymbolSet] insert-failed", {
      message: error.message,
      setId: input.setId,
    });
    throw new Error("symbol-set-report-failed");
  }
  return { ok: true };
}

export type FlaggedSetRow = {
  setId: string;
  name: string;
  ownerFamilyId: string;
  visibility: SetVisibility;
  moderationState: ModerationState;
  flagCount: number;
  reports: Array<{ id: string; reason: string; createdAt: string; status: string }>;
};

export async function listFlaggedSymbolSets(accessToken: string): Promise<FlaggedSetRow[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!admin.isFounder) throw new Error("founder-required");

  const { data: reports } = await db()
    .from("symbol_set_reports")
    .select("id, symbol_set_id, reason, status, created_at")
    .order("created_at", { ascending: false })
    .limit(300);
  const reportRows = (reports ?? []) as any[];
  if (!reportRows.length) return [];

  const { data: sets } = await db()
    .from("symbol_sets")
    .select("id, family_id, name, visibility, moderation_state, flag_count")
    .in("id", Array.from(new Set(reportRows.map((r) => r.symbol_set_id))));

  return ((sets ?? []) as any[]).map((set) => ({
    setId: set.id,
    name: set.name,
    ownerFamilyId: set.family_id,
    visibility: set.visibility as SetVisibility,
    moderationState: set.moderation_state as ModerationState,
    flagCount: set.flag_count ?? 0,
    reports: reportRows
      .filter((r) => r.symbol_set_id === set.id)
      .map((r) => ({ id: r.id, reason: r.reason, createdAt: r.created_at, status: r.status })),
  }));
}

/**
 * Founder moderation. `archive` forcibly demotes the set back to `private` and
 * marks it archived, which removes it from every shared read path. Installed
 * forks keep working — they are independent rows.
 */
export async function moderateSymbolSet(
  accessToken: string,
  input: { setId: string; action: "archive" | "dismiss" },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!admin.isFounder) throw new Error("founder-required");

  const { data: set } = await db()
    .from("symbol_sets")
    .select("id, family_id, visibility, moderation_state")
    .eq("id", input.setId)
    .maybeSingle();
  if (!set) throw new Error("symbol-set-not-found");

  const patch =
    input.action === "archive"
      ? { visibility: "private", moderation_state: "archived", published_at: null }
      : { moderation_state: "clean" };

  const { error } = await db()
    .from("symbol_sets")
    .update({ ...patch, updated_by: admin.userId })
    .eq("id", input.setId);
  if (error) throw new Error("symbol-set-moderate-failed");

  await db()
    .from("symbol_set_reports")
    .update({
      status: input.action === "archive" ? "actioned" : "dismissed",
      resolved_at: new Date().toISOString(),
      resolved_by: admin.userId,
    })
    .eq("symbol_set_id", input.setId)
    .eq("status", "open");

  await db()
    .from("audit_events")
    .insert({
      family_id: admin.familyId,
      actor_user_id: admin.userId,
      action:
        input.action === "archive"
          ? "symbol_set_moderated_archive"
          : "symbol_set_moderated_dismiss",
      entity_table: "symbol_sets",
      entity_id: input.setId,
      before: { visibility: set.visibility, moderation_state: set.moderation_state },
      after: patch,
      metadata: { owner_family_id: set.family_id },
    });

  return { ok: true };
}

/**
 * Soft-delete a PRIVATE set the caller owns. Shared sets must be unpublished
 * first — other tenants may be browsing them.
 */
export async function deleteSymbolSet(accessToken: string, setId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data: set } = await db()
    .from("symbol_sets")
    .select("id, family_id, visibility, is_system")
    .eq("id", setId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!set) throw new Error("symbol-set-not-found");
  if (set.visibility !== "private") throw new Error("symbol-set-shared-locked");

  const { data: family } = await db()
    .from("families")
    .select("id, active_symbol_set_id")
    .eq("id", admin.familyId)
    .maybeSingle();
  if (family?.active_symbol_set_id === setId) throw new Error("symbol-set-active-locked");

  const { error } = await db()
    .from("symbol_sets")
    .update({ is_deleted: true, updated_by: admin.userId })
    .eq("id", setId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("symbol-set-delete-failed");

  await db()
    .from("audit_events")
    .insert({
      family_id: admin.familyId,
      actor_user_id: admin.userId,
      action: "symbol_set_deleted",
      entity_table: "symbol_sets",
      entity_id: setId,
      before: { is_deleted: false },
      after: { is_deleted: true },
      metadata: {},
    });

  return { ok: true };
}

/* ──────────────────────────────────────────────────────────────────────────
 * Official tier (founder only)
 * ────────────────────────────────────────────────────────────────────────── */

/**
 * Promote a shared set to the `official` tier, or demote it back to
 * `community`. Founder-only, and it reuses the publish gate so an official set
 * can never contain personal photos or non-canonical-only coverage.
 */
export async function setSymbolSetOfficial(
  accessToken: string,
  input: { setId: string; official: boolean },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!admin.isFounder) throw new Error("founder-required");

  const { data: set } = await db()
    .from("symbol_sets")
    .select("id, family_id, visibility, moderation_state")
    .eq("id", input.setId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!set) throw new Error("symbol-set-not-found");

  if (input.official) {
    if (set.moderation_state === "archived") throw new Error("symbol-set-archived");
    // Gate against the OWNER's projection, not the founder's tenant.
    const { projection, gate } = await loadPublishContext({ familyId: set.family_id }, input.setId);
    if (!gate.ok && gate.reason === "contains-personal-photos") {
      throw new Error("symbol-set-publish-blocked:contains-personal-photos");
    }
    if (projection.shared.length === 0) {
      throw new Error("symbol-set-publish-blocked:insufficient-coverage");
    }
  }

  const nextVisibility = input.official ? "official" : "community";
  const { error } = await db()
    .from("symbol_sets")
    .update({
      visibility: nextVisibility,
      published_at: new Date().toISOString(),
      updated_by: admin.userId,
    })
    .eq("id", input.setId);
  if (error) throw new Error("symbol-set-official-failed");

  await db()
    .from("audit_events")
    .insert({
      family_id: admin.familyId,
      actor_user_id: admin.userId,
      action: input.official ? "symbol_set_promoted_official" : "symbol_set_demoted_community",
      entity_table: "symbol_sets",
      entity_id: input.setId,
      before: { visibility: set.visibility },
      after: { visibility: nextVisibility },
      metadata: { owner_family_id: set.family_id },
    });

  return { ok: true, visibility: nextVisibility as SetVisibility };
}

/* ──────────────────────────────────────────────────────────────────────────
 * Canonical concept proposals
 * ────────────────────────────────────────────────────────────────────────── */

export type ConceptProposalRow = {
  id: string;
  conceptKey: string;
  labelDe: string | null;
  labelEn: string | null;
  rationale: string | null;
  status: string;
  /** `promote` asks to join the vocabulary, `retire` asks to leave it. */
  kind: "promote" | "retire";
  createdAt: string;
};

/**
 * A withheld symbol is a dead end unless the tenant can ask for the concept to
 * join the canonical vocabulary. One open proposal per family + key.
 */
export async function proposeCanonicalConcept(
  accessToken: string,
  input: { conceptKey: string; label: string; rationale?: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const conceptKey = input.conceptKey.trim().toLowerCase();
  if (!conceptKey) throw new Error("concept-key-required");

  const { data: canonical } = await db()
    .from("concept_registry")
    .select("concept_key")
    .eq("concept_key", conceptKey)
    .maybeSingle();
  if (canonical) return { ok: true, alreadyCanonical: true, duplicate: false };

  const { data: existing } = await db()
    .from("concept_registry_requests")
    .select("id, status")
    .eq("family_id", admin.familyId)
    .eq("concept_key", conceptKey)
    .eq("status", "open")
    .maybeSingle();
  if (existing) return { ok: true, alreadyCanonical: false, duplicate: true };

  const label = input.label.trim().slice(0, 120) || conceptKey;
  const { error } = await db()
    .from("concept_registry_requests")
    .insert({
      family_id: admin.familyId,
      concept_key: conceptKey,
      label_de: label,
      label_en: label,
      rationale: (input.rationale ?? "").trim().slice(0, 500) || null,
      status: "open",
    });
  if (error) {
    console.error("[proposeCanonicalConcept] insert-failed", {
      message: error.message,
      conceptKey,
    });
    throw new Error("concept-proposal-failed");
  }
  return { ok: true, alreadyCanonical: false, duplicate: false };
}

/** Founder queue of open proposals. */
export async function listConceptProposals(accessToken: string): Promise<ConceptProposalRow[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!admin.isFounder) throw new Error("founder-required");

  const { data } = await db()
    .from("concept_registry_requests")
    .select("id, concept_key, label_de, label_en, rationale, status, kind, created_at")
    .eq("status", "open")
    .order("created_at", { ascending: true })
    .limit(200);

  return ((data ?? []) as any[]).map((row) => ({
    id: row.id,
    conceptKey: row.concept_key,
    labelDe: row.label_de ?? null,
    labelEn: row.label_en ?? null,
    rationale: row.rationale ?? null,
    status: row.status,
    kind: row.kind === "retire" ? "retire" : "promote",
    createdAt: row.created_at,
  }));
}

/** Founder decision: `approve` adds the key to the canonical vocabulary. */
export async function resolveConceptProposal(
  accessToken: string,
  input: { requestId: string; action: "approve" | "reject" },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!admin.isFounder) throw new Error("founder-required");

  const { data: request } = await db()
    .from("concept_registry_requests")
    .select("id, family_id, concept_key, label_de, label_en, status, kind")
    .eq("id", input.requestId)
    .maybeSingle();
  if (!request) throw new Error("concept-proposal-not-found");
  if (request.status !== "open") throw new Error("concept-proposal-resolved");

  if (input.action === "approve") {
    const retiring = request.kind === "retire";
    const { error: regError } = await db()
      .from("concept_registry")
      .upsert(
        {
          concept_key: request.concept_key,
          label_de: request.label_de ?? request.concept_key,
          label_en: request.label_en ?? request.concept_key,
          is_canonical: !retiring,
          retired_at: retiring ? new Date().toISOString() : null,
        },
        { onConflict: "concept_key" },
      );
    if (regError) throw new Error("concept-registry-write-failed");
  }

  const { error } = await db()
    .from("concept_registry_requests")
    .update({
      status: input.action === "approve" ? "approved" : "rejected",
      resolved_at: new Date().toISOString(),
      resolved_by: admin.userId,
    })
    .eq("id", input.requestId);
  if (error) throw new Error("concept-proposal-update-failed");

  await db()
    .from("audit_events")
    .insert({
      family_id: admin.familyId,
      actor_user_id: admin.userId,
      action:
        input.action === "approve" ? "concept_proposal_approved" : "concept_proposal_rejected",
      entity_table: "concept_registry_requests",
      entity_id: input.requestId,
      before: { status: "open" },
      after: { status: input.action === "approve" ? "approved" : "rejected" },
      metadata: { concept_key: request.concept_key, requester_family_id: request.family_id },
    });

  return { ok: true };
}
