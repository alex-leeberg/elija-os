/**
 * kidThemes.server.ts — the child's own picture-style switcher.
 *
 * The parent activates a theme in the admin area; this module lets the CHILD
 * flip between themes from the Kid View, but only between themes that can
 * actually paint today's plan (see `themeCoverage`). Everything runs through
 * the same `activateSymbolSet` path the parent uses, so the subscription model,
 * audit trail and live broadcast stay identical.
 */
import { fetchAllRows } from "./fetchAllRows";
import { loadDemoStepGuard } from "@/server/demoStepGuard.server";
import { resolveFamilyLiveDayKey } from "./dayRollover.server";
import { canSubscribeToSet } from "@elija-os/core/symbols/subscriptionResolve";
import { kidThemeOptions, pickThemeSampleKey } from "@elija-os/core/symbols/themeCoverage";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { activateSymbolSet } from "./adminSymbols.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

export type KidThemeOption = {
  setId: string;
  name: string;
  coverage: number;
  isActive: boolean;
  /** Sample artwork from today's plan, for the tile. */
  sampleStoragePath: string | null;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Canonical concept keys planned for today. Routine containers are skipped
 * (they carry no artwork) and rows whose stored key is a raw activity id are
 * resolved to the real concept_key — otherwise coverage dropped below 80%.
 */
export async function todayConceptKeys(familyId: string): Promise<string[]> {
  const db = supabaseAdmin as any;
  const { data: day } = await db
    .from("planned_days")
    .select("id")
    .eq("family_id", familyId)
    .eq("plan_date", await resolveFamilyLiveDayKey(familyId))
    .eq("is_deleted", false)
    .maybeSingle();
  if (!day?.id) return [];

  const { data: items } = await db
    .from("planned_day_items")
    .select("activity_concept_id, concept_key, is_routine")
    .eq("family_id", familyId)
    .eq("planned_day_id", day.id)
    .eq("is_deleted", false);

  const rows = ((items ?? []) as Array<{
    activity_concept_id: string | null;
    concept_key: string | null;
    is_routine: boolean | null;
  }>).filter((row) => !row.is_routine && row.concept_key !== "routine");

  const lookupIds = new Set<string>();
  for (const row of rows) {
    if (row.activity_concept_id) lookupIds.add(row.activity_concept_id);
    if (row.concept_key && UUID_RE.test(row.concept_key)) lookupIds.add(row.concept_key);
  }
  const keyById = await resolveConceptKeys(Array.from(lookupIds));

  const keys = new Set<string>();
  for (const row of rows) {
    let key = row.concept_key;
    if (!key || UUID_RE.test(key)) {
      key = (row.activity_concept_id && keyById.get(row.activity_concept_id)) ||
        (key ? keyById.get(key) ?? null : null);
    }
    if (key && !UUID_RE.test(key)) keys.add(key);
  }
  return Array.from(keys);
}

async function resolveConceptKeys(ids: string[]): Promise<Map<string, string>> {
  const db = supabaseAdmin as any;
  const map = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await db
      .from("activity_concepts")
      .select("id, concept_key")
      .in("id", ids.slice(i, i + 150));
    for (const row of (data ?? []) as Array<{ id: string; concept_key: string | null }>) {
      if (row.concept_key) map.set(row.id, row.concept_key);
    }
  }
  return map;
}

/**
 * Themes the child may pick right now: own themes plus every shared theme,
 * filtered by today's coverage.
 */
export async function listKidThemeOptions(
  accessToken: string,
  activeConceptKey?: string | null,
): Promise<{
  options: KidThemeOption[];
  activeSetId: string | null;
}> {

  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;

  const [{ data: family }, { data: sets }, keys] = await Promise.all([
    db
      .from("families")
      .select("active_symbol_set_id")
      .eq("id", admin.familyId)
      .maybeSingle(),
    db
      .from("symbol_sets")
      .select("id, name, family_id, visibility, moderation_state, is_deleted")
      .eq("is_deleted", false),
    todayConceptKeys(admin.familyId),
  ]);
  // The Kid View may pass the activity id; the artwork is keyed by concept_key.
  if (activeConceptKey && UUID_RE.test(activeConceptKey)) {
    activeConceptKey = (await resolveConceptKeys([activeConceptKey])).get(activeConceptKey) ?? null;
  }

  const activeSetId: string | null = family?.active_symbol_set_id ?? null;
  const usable = ((sets ?? []) as Array<{
    id: string;
    name: string;
    family_id: string;
    visibility: "official" | "community" | "private";
    moderation_state: string | null;
    is_deleted: boolean | null;
  }>).filter((set) =>
    canSubscribeToSet(
      {
        setId: set.id,
        ownerFamilyId: set.family_id,
        visibility: set.visibility,
        moderationState: set.moderation_state,
        isDeleted: set.is_deleted,
      },
      admin.familyId,
    ),
  );
  if (!usable.length) return { options: [], activeSetId };

  // Artwork per theme, keyed by canonical concept_key. Own overrides and owner
  // artwork both count: either way the child sees a picture.
  const { data: assets } = await fetchAllRows((from, to) =>
    db
      .from("symbol_assets")
      .select("id, family_id, symbol_set_id, storage_path, activity_concept_id, activity_concepts!inner(concept_key)")
      .in(
        "symbol_set_id",
        usable.map((set) => set.id),
      )
      .eq("is_deleted", false)
      .order("id", { ascending: true })
      .range(from, to),
  );

  const demoStepGuard = await loadDemoStepGuard(admin.familyId);
  const coveredBySet = new Map<string, Set<string>>();
  const pathBySetAndKey = new Map<string, string>();
  for (const row of (assets ?? []) as Array<{
    family_id: string | null;
    symbol_set_id: string;
    storage_path: string;
    activity_concepts: { concept_key: string | null } | null;
  }>) {
    const key = row.activity_concepts?.concept_key;
    if (!key) continue;
    // Public demo: a micro step is never a theme sample.
    if (demoStepGuard?.stepConceptKeys.has(key)) continue;
    let bucket = coveredBySet.get(row.symbol_set_id);
    if (!bucket) {
      bucket = new Set<string>();
      coveredBySet.set(row.symbol_set_id, bucket);
    }
    bucket.add(key);
    const cell = `${row.symbol_set_id}::${key}`;
    if (!pathBySetAndKey.has(cell) || row.family_id === admin.familyId) pathBySetAndKey.set(cell, row.storage_path);
  }

  const options = kidThemeOptions({
    todayConceptKeys: keys,
    activeSetId,
    candidates: usable.map((set) => ({
      setId: set.id,
      name: set.name,
      coveredKeys: Array.from(coveredBySet.get(set.id) ?? []),
    })),
  });

  return {
    activeSetId,
    options: options.map((option) => {
      const sampleKey = pickThemeSampleKey({
        activeConceptKey: activeConceptKey ?? null,
        todayConceptKeys: keys,
        availableKeys: Array.from(coveredBySet.get(option.setId) ?? []),
      });
      return {
        setId: option.setId,
        name: option.name,
        coverage: option.coverage,
        isActive: option.setId === activeSetId,
        sampleStoragePath: sampleKey
          ? (pathBySetAndKey.get(`${option.setId}::${sampleKey}`) ?? null)
          : null,
      };
    }),
  };

}

/**
 * The child picked a theme. Guarded: only themes the switcher itself offered
 * can be activated, so a stale tile can never drop the family into a theme
 * with no artwork.
 */
export async function activateKidTheme(accessToken: string, setId: string) {
  const { options } = await listKidThemeOptions(accessToken);
  if (!options.some((option) => option.setId === setId)) {
    throw new Error("kid-theme-not-available");
  }
  return activateSymbolSet(accessToken, setId);
}
