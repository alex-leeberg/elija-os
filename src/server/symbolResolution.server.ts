/**
 * symbolResolution.server.ts — ONE place that answers
 * "which artwork does this family see for this activity?".
 *
 * Since themes are subscribed instead of copied, the active symbol set may be
 * owned by another tenant (the founder's official theme). A subscriber owns no
 * rows in that set unless it deliberately overrode a single activity, so every
 * read path that used to filter `symbol_assets.family_id = <family>` would come
 * up empty. Resolution order (see `resolveMatrix` in @elija/core):
 *
 *   own override  ->  theme owner artwork (matched by concept_key)  ->  none
 */
import { fetchAllRows } from "./fetchAllRows";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { loadDemoStepGuard } from "@/server/demoStepGuard.server";
import { orderFallbackSets } from "@elija-os/core/symbols/fallbackOrder";
import {
  chooseActiveSet,
  resolveMatrix,
  type AssetSource,
} from "@elija-os/core/symbols/subscriptionResolve";

export type ResolvedSymbolAssetRow = {
  id: string;
  activity_concept_id: string;
  storage_path: string | null;
  alt_text: string | null;
  updated_at: string | null;
  content_type?: string | null;
  metadata?: Record<string, unknown> | null;
};

export type ResolvedSymbolAsset = {
  row: ResolvedSymbolAssetRow;
  source: AssetSource;
};

const ASSET_COLUMNS =
  "id, activity_concept_id, storage_path, alt_text, updated_at, content_type, metadata";

export type FamilySymbolResolution = {
  activeSetId: string | null;
  activeSetName: string | null;
  activeSetUpdatedAt: string | null;
  /** True when the active set belongs to another tenant (subscription). */
  subscribed: boolean;
  /** conceptId (this family's activity_concepts.id) -> artwork */
  byConceptId: Map<string, ResolvedSymbolAsset>;
};

const SET_COLUMNS = "id, name, family_id, visibility, moderation_state, is_deleted, updated_at";

type SetRow = {
  id: string;
  name: string | null;
  family_id: string;
  visibility: "official" | "community" | "private";
  moderation_state: string | null;
  is_deleted: boolean | null;
  updated_at: string | null;
};

const toSubscribable = (row: SetRow) => ({
  setId: row.id,
  ownerFamilyId: row.family_id,
  visibility: row.visibility,
  moderationState: row.moderation_state,
  isDeleted: row.is_deleted,
});

/**
 * Resolves the family's visible artwork for every one of its activities.
 * Uses the service-role client, so callers must have authorised the family.
 */
export async function resolveFamilySymbolAssets(
  familyId: string,
): Promise<FamilySymbolResolution> {
  const db = supabaseAdmin as any;

  const [{ data: family }, { data: officialRows }] = await Promise.all([
    db.from("families").select("active_symbol_set_id").eq("id", familyId).maybeSingle(),
    db
      .from("symbol_sets")
      .select(SET_COLUMNS)
      .eq("visibility", "official")
      .eq("is_deleted", false)
      .order("created_at", { ascending: true }),
  ]);
  const storedSetId: string | null = family?.active_symbol_set_id ?? null;

  const empty: FamilySymbolResolution = {
    activeSetId: null,
    activeSetName: null,
    activeSetUpdatedAt: null,
    subscribed: false,
    byConceptId: new Map(),
  };

  const officialSets = (officialRows ?? []) as SetRow[];
  let storedSet: SetRow | null = null;
  if (storedSetId) {
    const local = officialSets.find((s) => s.id === storedSetId);
    if (local) storedSet = local;
    else {
      const { data } = await db.from("symbol_sets").select(SET_COLUMNS).eq("id", storedSetId).maybeSingle();
      storedSet = (data as SetRow | null) ?? null;
    }
  }

  /*
   * A subscribed theme can be withdrawn (archived, flagged away, deleted) — the
   * subscriber must not silently lose every image, so fall back to the first
   * usable official theme and persist that repair.
   */
  const choice = chooseActiveSet({
    callerFamilyId: familyId,
    activeSet: storedSet ? toSubscribable(storedSet) : null,
    officialSets: officialSets.map(toSubscribable),
  });
  if (!choice.setId) return empty;

  const activeSet: SetRow | null =
    choice.setId === storedSet?.id
      ? storedSet
      : (officialSets.find((s) => s.id === choice.setId) ?? null);
  if (!activeSet) return empty;

  if (choice.fellBack && choice.setId !== storedSetId) {
    const { error } = await db
      .from("families")
      .update({ active_symbol_set_id: choice.setId })
      .eq("id", familyId);
    if (error) {
      console.error("[resolveFamilySymbolAssets] fallback persist failed", {
        familyId,
        message: error.message,
      });
    }
  }

  const activeSetId = activeSet.id;
  const [{ data: concepts }, { data: ownAssets }] = await Promise.all([
    fetchAllRows((from, to) =>
      db
        .from("activity_concepts")
        .select("id, concept_key")
        .eq("family_id", familyId)
        .eq("is_deleted", false)
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      db
        .from("symbol_assets")
        .select(ASSET_COLUMNS)
        .eq("family_id", familyId)
        .eq("symbol_set_id", activeSetId)
        .eq("is_deleted", false)
        .order("id", { ascending: true })
        .range(from, to),
    ),
  ]);

  const ownerFamilyId: string = activeSet.family_id;
  const subscribed = ownerFamilyId !== familyId;

  const assetsByConceptKeyFor = async (
    setId: string,
    setOwnerFamilyId: string,
  ): Promise<Map<string, ResolvedSymbolAssetRow>> => {
    const [{ data: setAssets }, { data: setConcepts }] = await Promise.all([
      fetchAllRows((from, to) =>
        db
          .from("symbol_assets")
          .select(ASSET_COLUMNS)
          .eq("family_id", setOwnerFamilyId)
          .eq("symbol_set_id", setId)
          .eq("is_deleted", false)
          .order("id", { ascending: true })
          .range(from, to),
      ),
      fetchAllRows((from, to) =>
        db
          .from("activity_concepts")
          .select("id, concept_key")
          .eq("family_id", setOwnerFamilyId)
          .eq("is_deleted", false)
          .order("id", { ascending: true })
          .range(from, to),
      ),
    ]);
    const keyByConceptId = new Map<string, string>(
      ((setConcepts ?? []) as Array<{ id: string; concept_key: string }>).map((c) => [
        c.id,
        c.concept_key,
      ]),
    );
    const map = new Map<string, ResolvedSymbolAssetRow>();
    for (const row of (setAssets ?? []) as ResolvedSymbolAssetRow[]) {
      const key = keyByConceptId.get(row.activity_concept_id);
      if (!key) continue;
      map.set(key, row);
    }
    return map;
  };

  let ownerAssetsByConceptKey: Map<string, ResolvedSymbolAssetRow> | null = null;
  if (subscribed) {
    ownerAssetsByConceptKey = await assetsByConceptKeyFor(activeSetId, ownerFamilyId);
  }

  /*
   * A picture always beats a pictogram: when the active theme has no artwork
   * for an activity, the other official themes step in — in store order, which
   * is own private themes → Klar.
   */
  const { data: privateRows } = await db
    .from("symbol_sets")
    .select(SET_COLUMNS)
    .eq("family_id", familyId)
    .eq("visibility", "private")
    .eq("is_deleted", false);
  const fallbackSets = orderFallbackSets([...((privateRows ?? []) as SetRow[]), ...officialSets], {
    familyId,
    activeSetId,
  });
  const fallbackAssetsByConceptKey = await Promise.all(
    fallbackSets.map((set) => assetsByConceptKeyFor(set.id, set.family_id)),
  );

  const ownAssetsByConceptId = new Map<string, ResolvedSymbolAssetRow>();
  for (const row of (ownAssets ?? []) as ResolvedSymbolAssetRow[]) {
    ownAssetsByConceptId.set(row.activity_concept_id, row);
  }

  const resolved = resolveMatrix<ResolvedSymbolAssetRow>({
    concepts: ((concepts ?? []) as Array<{ id: string; concept_key: string }>).map((c) => ({
      id: c.id,
      conceptKey: c.concept_key,
    })),
    ownAssetsByConceptId,
    ownerAssetsByConceptKey,
    fallbackAssetsByConceptKey,
  });


  // Public demo: micro steps only ever show Klar artwork (or nothing).
  const demoGuard = await loadDemoStepGuard(familyId);
  if (demoGuard) {
    for (const c of (concepts ?? []) as Array<{ id: string; concept_key: string }>) {
      if (!demoGuard.stepConceptIds.has(c.id)) continue;
      const klar = demoGuard.klarAssetByConceptKey.get(c.concept_key);
      if (klar) resolved.set(c.id, { row: klar, source: activeSetId === demoGuard.klarSetId ? "subscribed" : "otherTheme" });
      else resolved.delete(c.id);
    }
  }

  return {
    activeSetId: activeSet.id,
    activeSetName: activeSet.name ?? null,
    activeSetUpdatedAt: activeSet.updated_at ?? null,
    subscribed,
    byConceptId: resolved,
  };
}
