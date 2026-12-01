/**
 * childChoice.server — server-only logic for "Veto & Mitbestimmung durch dein
 * Kind".
 *
 * Three responsibilities, nothing else:
 *   1. Serve the child's choice catalogue (released activities + counters).
 *   2. Execute a veto: drop the refused card from today, splice the chosen
 *      activity into exactly that slot (everything after it moves back), and
 *      record both decisions.
 *   3. Toggle the per-activity release flag (family value, or — for the
 *      founder — the shared-library default for every family).
 *
 * Learning data is deliberately split:
 *   - `child_choice_stats`  → one bounded row per family+activity (counters).
 *   - `event_logs`          → the append-only detail row the AI reads later.
 * No new event table, no unbounded growth beyond the existing retention.
 */
import { randomUUID } from "crypto";
import { buildSentence } from "@elija-os/core/voice/utterance";
import { DEFAULT_CHILD_NAME } from "@elija-os/core/tenant/childName";
import {
  resolveTagIdentities,
  type TagIdentityRow,
} from "@elija-os/core/kid/tagIdentity";
import { normalizeCoverMode } from "@elija-os/core/kid/categoryCollage";
import {
  cleanChildChoiceMode,
  resolveChildChoiceMode,
  type ChildChoiceMode,
} from "@elija-os/core/kid/childChoiceMode";
import { selectableFlowConcepts } from "@elija-os/core/kid/childChoice";
import {
  SIGNED_URL_TTL_SECONDS,
  listThumbnailTransform,
} from "@elija-os/core/symbols/thumbnailContract";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

type AnyClient = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const db = () => supabaseAdmin as unknown as AnyClient;

export type ChildChoiceCatalogue = {
  vetoEnabled: boolean;
  concepts: Array<{
    id: string;
    conceptKey: string;
    label: string;
    tags: string[];
    childChoiceReleased: boolean | null;
    flowChoiceReleased: boolean | null;
    registryFlowDefault: boolean;
    registryDefault: boolean;
    childChoiceMode: ChildChoiceMode;
    registryDefaultMode: ChildChoiceMode;
    energyDelta: number | null;
    minDurationSeconds: number;
    estimatedDurationMinutes: number | null;
  }>;
  stats: Array<{
    activityConceptId: string;
    chosenCount: number;
    vetoCount: number;
    lastChosenAt: string | null;
    lastVetoAt: string | null;
  }>;
  /** `tag → the ONE picture the parent picked/uploaded` (signed url). */
  coverByTag: Record<string, string | null>;
  /** `tag → 'collage' | 'image'`; default is the collage standard. */
  coverModeByTag: Record<string, string>;
  /** `tag → child-facing category name` (curated by the parent / standard). */
  labelByTag: Record<string, string>;
  /** Categories the parent switched off for the child's screen. */
  hiddenTags: string[];
};



/** Everything the kid drawer and the parent insights need, in one round-trip. */
export async function getChildChoiceCatalogue(accessToken: string): Promise<ChildChoiceCatalogue> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = db();

  const [
    { data: settings },
    { data: concepts },
    { data: stats },
    { data: registry },
    { data: tagRows },
    { data: tagStandards },
  ] =
    await Promise.all([
      client
        .from("family_settings")
        .select("kid_view_veto_enabled")
        .eq("family_id", admin.familyId)
        .maybeSingle(),
      client
        .from("activity_concepts")
        .select(
          "id, concept_key, label, tags, child_choice_released, child_choice_mode, flow_choice_released, energy_delta, default_min_duration_seconds, default_estimated_duration_minutes",
        )
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false)
        // Micro-steps belong to their parent activity — they must never appear
        // as something the child can pick instead.
        .is("parent_concept_id", null)
        .order("label", { ascending: true }),
      client
        .from("child_choice_stats")
        .select("activity_concept_id, chosen_count, veto_count, last_chosen_at, last_veto_at")
        .eq("family_id", admin.familyId),
      client.from("concept_registry").select("concept_key, default_child_choice, default_child_choice_mode, default_flow_choice").is("retired_at", null),
      client
        .from("family_tag_settings")
        .select(
          "tag_name, cover_symbol_asset_id, display_label, kid_label, kid_cover_path, kid_cover_mode, kid_visible",
        )
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false),
      client
        .from("tag_registry")
        .select(
          "tag_name, display_label, kid_label, lucide_icon, kid_cover_path, kid_cover_mode, kid_visible",
        ),
    ]);

  const registryDefaults = new Map<string, boolean>(
    ((registry ?? []) as Array<{ concept_key: string; default_child_choice: boolean }>).map((row) => [
      row.concept_key,
      row.default_child_choice === true,
    ]),
  );
  const registryModeDefaults = new Map<string, ChildChoiceMode>(
    ((registry ?? []) as AnyClient[]).map((row) => [
      row.concept_key as string,
      cleanChildChoiceMode(row.default_child_choice_mode) ?? "flexible",
    ]),
  );
  const registryFlowDefaults = new Map<string, boolean>(
    ((registry ?? []) as AnyClient[]).map((row) => [
      row.concept_key as string,
      row.default_flow_choice === true,
    ]),
  );

  const coverByTag: Record<string, string | null> = {};
  const coverModeByTag: Record<string, string> = {};
  const tagCoverRows = (tagRows ?? []) as Array<{
    tag_name: string;
    cover_symbol_asset_id: string | null;
    display_label: string | null;
    kid_label: string | null;
    kid_cover_path: string | null;
    kid_cover_mode: string | null;
    kid_visible: boolean | null;
  }>;
  // Legacy rows stored an asset id instead of a storage path — resolve those so
  // an old choice keeps working after the switch to signed urls.
  const coverAssetIds = tagCoverRows
    .map((row) => row.cover_symbol_asset_id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  const pathByAssetId = new Map<string, string>();
  if (coverAssetIds.length > 0) {
    const { data: coverAssets } = await client
      .from("symbol_assets")
      .select("id, storage_path")
      .in("id", coverAssetIds);
    for (const asset of (coverAssets ?? []) as Array<{ id: string; storage_path: string | null }>) {
      if (asset.storage_path) pathByAssetId.set(asset.id, asset.storage_path);
    }
  }

  // Category identity: family row wins, shared standard second, technical tag
  // last — the exact same resolution the parent workbench renders.
  const familyByTag: Record<string, TagIdentityRow> = {};
  const familyModeByTag = new Map<string, string | null>();
  const registryModeByTag = new Map<string, string | null>();
  for (const row of tagCoverRows) {
    const key = String(row.tag_name).trim().toLowerCase();
    familyByTag[key] = {
      displayLabel: row.display_label,
      kidLabel: row.kid_label,
      kidCoverPath: row.kid_cover_path,
      kidVisible: row.kid_visible,
    };
    familyModeByTag.set(key, row.kid_cover_mode ?? null);
  }
  const registryByTag: Record<string, TagIdentityRow> = {};
  for (const row of (tagStandards ?? []) as AnyClient[]) {
    const key = String(row.tag_name).trim().toLowerCase();
    registryByTag[key] = {
      displayLabel: row.display_label,
      kidLabel: row.kid_label,
      lucideIcon: row.lucide_icon,
      kidCoverPath: row.kid_cover_path,
      kidVisible: row.kid_visible,
    };
    registryModeByTag.set(key, row.kid_cover_mode ?? null);
  }
  const allTags = new Set<string>([...Object.keys(familyByTag), ...Object.keys(registryByTag)]);
  for (const row of ((concepts ?? []) as AnyClient[])) {
    for (const tag of Array.isArray(row.tags) ? (row.tags as string[]) : []) {
      const key = tag.trim().toLowerCase();
      if (key) allTags.add(key);
    }
  }
  const identities = resolveTagIdentities([...allTags], familyByTag, registryByTag);

  const labelByTag: Record<string, string> = {};
  const hiddenTags: string[] = [];
  // The child's screen loads pictures like every other symbol: a signed Storage
  // url. The authenticated `/api/symbol-asset` proxy can NOT be used here —
  // an <img> cannot send a bearer token, which is why category tiles used to
  // render as broken placeholders.
  const coverPathByTag = new Map<string, string>();
  for (const [tag, identity] of Object.entries(identities)) {
    labelByTag[tag] = identity.kidLabel;
    if (!identity.kidVisible) hiddenTags.push(tag);
    coverModeByTag[tag] = normalizeCoverMode(
      familyModeByTag.get(tag) ?? registryModeByTag.get(tag) ?? null,
    );
    const legacyAssetId =
      tagCoverRows.find((row) => String(row.tag_name).trim().toLowerCase() === tag)
        ?.cover_symbol_asset_id ?? null;
    const path =
      identity.kidCoverPath ?? (legacyAssetId ? pathByAssetId.get(legacyAssetId) ?? null : null);
    coverByTag[tag] = null;
    if (path) coverPathByTag.set(tag, path);
  }

  await Promise.all(
    [...coverPathByTag.entries()].map(async ([tag, path]) => {
      const { data } = await supabaseAdmin.storage
        .from("symbol-assets")
        .createSignedUrl(path, SIGNED_URL_TTL_SECONDS, { transform: listThumbnailTransform() });
      coverByTag[tag] = data?.signedUrl ?? null;
    }),
  );


  return {
    vetoEnabled: settings?.kid_view_veto_enabled === true,
    concepts: ((concepts ?? []) as AnyClient[]).map((row) => ({
      id: row.id as string,
      conceptKey: row.concept_key as string,
      label: row.label as string,
      tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
      childChoiceReleased:
        typeof row.child_choice_released === "boolean" ? row.child_choice_released : null,
      flowChoiceReleased:
        typeof row.flow_choice_released === "boolean" ? row.flow_choice_released : null,
      registryFlowDefault: registryFlowDefaults.get(row.concept_key as string) === true,
      registryDefault: registryDefaults.get(row.concept_key as string) === true,
      childChoiceMode: resolveChildChoiceMode({
        childChoiceMode: row.child_choice_mode,
        registryDefaultMode: registryModeDefaults.get(row.concept_key as string),
        childChoiceReleased: row.child_choice_released,
        registryDefault: registryDefaults.get(row.concept_key as string),
      }),
      registryDefaultMode: registryModeDefaults.get(row.concept_key as string) ?? "flexible",
      energyDelta: typeof row.energy_delta === "number" ? row.energy_delta : null,
      minDurationSeconds:
        typeof row.default_min_duration_seconds === "number" ? row.default_min_duration_seconds : 0,
      estimatedDurationMinutes:
        typeof row.default_estimated_duration_minutes === "number"
          ? row.default_estimated_duration_minutes
          : null,
    })),
    stats: ((stats ?? []) as AnyClient[]).map((row) => ({
      activityConceptId: row.activity_concept_id as string,
      chosenCount: typeof row.chosen_count === "number" ? row.chosen_count : 0,
      vetoCount: typeof row.veto_count === "number" ? row.veto_count : 0,
      lastChosenAt: (row.last_chosen_at as string | null) ?? null,
      lastVetoAt: (row.last_veto_at as string | null) ?? null,
    })),
    coverByTag,
    coverModeByTag,

    labelByTag,
    hiddenTags,
  };
}

async function bumpStat(
  familyId: string,
  activityConceptId: string,
  kind: "chosen" | "veto",
): Promise<void> {
  const client = db();
  const nowIso = new Date().toISOString();
  const { data: existing } = await client
    .from("child_choice_stats")
    .select("id, chosen_count, veto_count")
    .eq("family_id", familyId)
    .eq("activity_concept_id", activityConceptId)
    .maybeSingle();

  if (existing) {
    await client
      .from("child_choice_stats")
      .update(
        kind === "chosen"
          ? { chosen_count: (existing.chosen_count ?? 0) + 1, last_chosen_at: nowIso }
          : { veto_count: (existing.veto_count ?? 0) + 1, last_veto_at: nowIso },
      )
      .eq("id", existing.id);
    return;
  }

  await client.from("child_choice_stats").insert({
    family_id: familyId,
    activity_concept_id: activityConceptId,
    chosen_count: kind === "chosen" ? 1 : 0,
    veto_count: kind === "veto" ? 1 : 0,
    last_chosen_at: kind === "chosen" ? nowIso : null,
    last_veto_at: kind === "veto" ? nowIso : null,
  });
}

/**
 * The child refused the active card and picked a substitute.
 *
 * Past items are untouched by construction: we only ever operate on the slot
 * of the refused item (which is by definition the current one) and let
 * `addPlannedItem` push the following siblings back by one position.
 */
export async function applyChildVeto(
  accessToken: string,
  input: {
    vetoedItemId: string;
    chosenConceptId: string;
    elapsedSeconds?: number;
    categoryTag?: string | null;
    /** Language of the child's screen — the protocol quotes the child verbatim. */
    locale?: "de" | "en";
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = db();

  const { data: vetoed } = await client
    .from("planned_day_items")
    .select(
      "id, activity_concept_id, label, planned_day_id, planned_days(plan_date)",
    )
    .eq("id", input.vetoedItemId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!vetoed) throw new Error("veto-item-not-found");
  const planDate: string | null = vetoed.planned_days?.plan_date ?? null;
  if (!planDate) throw new Error("veto-plan-date-missing");

  const { data: vetoedConcept } = await client
    .from("activity_concepts")
    .select("child_choice_mode")
    .eq("id", vetoed.activity_concept_id)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (cleanChildChoiceMode(vetoedConcept?.child_choice_mode) !== "free_choice") {
    throw new Error("choice-not-allowed-for-current-activity");
  }

  const { data: chosen } = await client
    .from("activity_concepts")
    .select(
      "id, concept_key, label, tags, child_choice_released, child_choice_mode, default_min_duration_seconds, default_estimated_duration_minutes",
    )
    .eq("id", input.chosenConceptId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!chosen) throw new Error("choice-concept-not-found");
  if (cleanChildChoiceMode(chosen.child_choice_mode) !== "free_choice") {
    throw new Error("choice-concept-not-released");
  }

  const nowIso = new Date().toISOString();
  const elapsed =
    typeof input.elapsedSeconds === "number" && Number.isFinite(input.elapsedSeconds)
      ? Math.max(0, Math.round(input.elapsedSeconds))
      : null;

  // The two sentences and the sender name are built here (not in SQL) so the
  // parent protocol quotes the child in the family's language.
  const locale = input.locale === "en" ? "en" : "de";
  const { data: childRow } = await client
    .from("child_profiles")
    .select("display_name")
    .eq("family_id", admin.familyId)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  const childName =
    (typeof childRow?.display_name === "string" ? childRow.display_name.trim() : "") ||
    DEFAULT_CHILD_NAME;

  const mutationId = randomUUID();
  const { data: commandResult, error: commandError } = await client.rpc(
    "day_flow_apply_child_veto",
    {
      p_family_id: admin.familyId,
      p_actor_user_id: admin.userId,
      p_vetoed_item_id: input.vetoedItemId,
      p_chosen_concept_id: input.chosenConceptId,
      p_idempotency_key: mutationId,
      p_category_tag: input.categoryTag ?? null,
      p_elapsed_seconds: elapsed,
      p_occurred_at: nowIso,
      p_child_name: childName,
      p_refusal_text: buildSentence("refuse", vetoed.label ?? null, locale),
      p_wish_text: buildSentence("want", (chosen.label as string | null) ?? null, locale),
    },
  );
  if (commandError) {
    // The kid screen stays calm, so this log is the ONLY place a rejected veto
    // becomes visible. Never remove it.
    // eslint-disable-next-line no-console
    console.error("[applyChildVeto] rpc rejected", {
      familyId: admin.familyId,
      vetoedItemId: input.vetoedItemId,
      chosenConceptId: input.chosenConceptId,
      planDate,
      reason: commandError.message,
    });
    throw new Error(`child-veto-failed:${commandError.message}`);
  }
  const insertedId = commandResult?.plannedDayItemId as string | undefined;
  if (!insertedId) throw new Error("child-veto-result-missing");

  if (vetoed.activity_concept_id) {
    await bumpStat(admin.familyId, vetoed.activity_concept_id as string, "veto");
  }
  await bumpStat(admin.familyId, chosen.id as string, "chosen");

  // Append-only learning detail for the AI. Best-effort: never block the plan.
  try {
    // PostgREST returns `{ error }` instead of throwing, so a failed insert
    // used to leave no trace at all. We inspect the error explicitly.
    const { error: logError } = await client.from("event_logs").insert([
      {
        family_id: admin.familyId,
        // `planner_item_id` still FKs to the legacy `planner_items` table, so
        // passing a planned_day_items id made EVERY veto learning row fail the
        // constraint (silently, because this write is best-effort). The id now
        // travels in metadata instead.
        planner_item_id: null,
        activity_concept_id: vetoed.activity_concept_id ?? null,
        event_type: "child_veto",
        occurred_at: nowIso,
        metadata: {
          planned_day_item_id: input.vetoedItemId,
          replaced_by_concept_id: chosen.id,
          replaced_by_label: chosen.label,
          elapsed_seconds: elapsed,
          category_tag: input.categoryTag ?? null,
        },
      },
      {
        family_id: admin.familyId,
        planner_item_id: null,
        activity_concept_id: chosen.id,
        event_type: "child_choice",
        occurred_at: nowIso,
        metadata: {
          planned_day_item_id: insertedId,
          replaced_concept_id: vetoed.activity_concept_id ?? null,
          replaced_label: vetoed.label ?? null,
          category_tag: input.categoryTag ?? null,
        },
      },
    ]);
    if (logError) throw logError;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("[applyChildVeto] event_logs write failed", err);
  }

  return { ok: true as const, plannedDayItemId: insertedId, revision: commandResult.revision };
}

/**
 * Put a child-selected regulating activity in front of the current card.
 * Unlike veto, the current card is retained and becomes the next sibling.
 */
export async function insertChildFlow(
  accessToken: string,
  input: {
    activeItemId: string;
    chosenConceptId: string;
    idempotencyKey: string;
    categoryTag?: string | null;
    locale?: "de" | "en";
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = db();
  const { data: active } = await client
    .from("planned_day_items")
    .select("id, label")
    .eq("id", input.activeItemId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!active) throw new Error("flow-active-item-not-found");

  const { data: chosen } = await client
    .from("activity_concepts")
    .select("id, concept_key, label, tags, child_choice_mode, child_choice_released, flow_choice_released")
    .eq("id", input.chosenConceptId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!chosen) throw new Error("flow-concept-not-found");
  const { data: registryChoice } = await client
    .from("concept_registry")
    .select("default_child_choice, default_child_choice_mode, default_flow_choice")
    .eq("concept_key", chosen.concept_key)
    .is("retired_at", null)
    .maybeSingle();
  const chosenMode = resolveChildChoiceMode({
    childChoiceMode: chosen.child_choice_mode,
    registryDefaultMode: registryChoice?.default_child_choice_mode,
    childChoiceReleased: chosen.child_choice_released,
    registryDefault: registryChoice?.default_child_choice,
  });
  // Flow only inserts before the active item, so an explicit Flow mark beats
  // "fixed anchor" — the same rule the child's Flow list applies.
  if (chosenMode === "fixed_anchor" && chosen.flow_choice_released !== true) {
    throw new Error("flow-concept-not-released");
  }
  if (
    selectableFlowConcepts([
      {
        id: chosen.id as string,
        label: chosen.label as string,
        tags: Array.isArray(chosen.tags) ? (chosen.tags as string[]) : [],
        childChoiceMode: chosenMode,
        childChoiceReleased: chosen.child_choice_released,
        flowChoiceReleased: chosen.flow_choice_released,
        registryFlowDefault: registryChoice?.default_flow_choice === true,
      },
    ]).length !== 1
  ) {
    throw new Error("flow-concept-not-regulating");
  }

  const { data: childRow } = await client
    .from("child_profiles")
    .select("display_name")
    .eq("family_id", admin.familyId)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  const childName =
    (typeof childRow?.display_name === "string" ? childRow.display_name.trim() : "") ||
    DEFAULT_CHILD_NAME;
  const locale = input.locale === "en" ? "en" : "de";
  const notificationText =
    locale === "en"
      ? `${childName} is taking flow time: ${chosen.label}. Then ${active.label} stays next.`
      : `${childName} nimmt sich Flow-Zeit: ${chosen.label}. Danach bleibt ${active.label} als Nächstes.`;
  const nowIso = new Date().toISOString();
  const { data, error } = await client.rpc("day_flow_insert_child_regulation", {
    p_family_id: admin.familyId,
    p_actor_user_id: admin.userId,
    p_active_item_id: input.activeItemId,
    p_chosen_concept_id: input.chosenConceptId,
    p_idempotency_key: input.idempotencyKey,
    p_category_tag: input.categoryTag ?? null,
    p_occurred_at: nowIso,
    p_child_name: childName,
    p_notification_text: notificationText,
  });
  if (error) throw new Error(`child-flow-failed:${error.message}`);
  const insertedId = data?.plannedDayItemId as string | undefined;
  if (!insertedId) throw new Error("child-flow-result-missing");

  return {
    ok: true as const,
    plannedDayItemId: insertedId,
    revision: data.revision,
    episodeId: data.episodeId as string | undefined,
    deduplicated: data.deduplicated === true,
  };
}

/**
 * Parent takes back a child veto: the protocol tombstone disappears.
 *
 * The row itself STAYS deleted (the substitute already took its slot) — we only
 * clear `child_vetoed_at`, which is the flag that keeps a deleted row visible
 * in the day protocol. Without this a mis-tap ("Kind tippt daneben") would sit
 * in the log forever, since the tombstone is re-fetched on every day load.
 */
export async function clearChildVeto(
  accessToken: string,
  input: { plannedDayItemId: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { error } = await db()
    .from("planned_day_items")
    .update({ child_vetoed_at: null })
    .eq("id", input.plannedDayItemId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error(error.message);
  return { ok: true as const };
}

/**
 * Release / lock an activity for the child's choice screen.
 * `released: null` resets the family value back to "inherit shared default".
 * `propagateToAllFamilies` is founder-only and writes the shared default.
 */
export async function setChildChoiceRelease(
  accessToken: string,
  input: { conceptId: string; released: boolean | null; propagateToAllFamilies?: boolean },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = db();
  if (admin.role !== "admin") throw new Error("not-authorized");

  const { data: concept } = await client
    .from("activity_concepts")
    .select("id, concept_key")
    .eq("id", input.conceptId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!concept) throw new Error("concept-not-found");

  await client
    .from("activity_concepts")
    .update({
      child_choice_released: input.released,
      updated_at: new Date().toISOString(),
      updated_by: admin.userId,
    })
    .eq("id", input.conceptId)
    .eq("family_id", admin.familyId);

  let propagated = false;
  if (input.propagateToAllFamilies && (admin as AnyClient).isFounder && input.released !== null) {
    const { error } = await client
      .from("concept_registry")
      .update({ default_child_choice: input.released, updated_at: new Date().toISOString() })
      .eq("concept_key", concept.concept_key);
    propagated = !error;
  }

  return { ok: true as const, propagated };
}

/** Move the current flexible activity behind its open siblings, atomically. */
export async function delayCurrentActivity(
  accessToken: string,
  input: { plannedDayItemId: string; idempotencyKey: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data, error } = await db().rpc("day_flow_delay_current_activity", {
    p_family_id: admin.familyId,
    p_actor_user_id: admin.userId,
    p_item_id: input.plannedDayItemId,
    p_idempotency_key: input.idempotencyKey,
    p_occurred_at: new Date().toISOString(),
  });
  if (error) throw new Error(`child-delay-failed:${error.message}`);
  return data;
}

/** Accept a proposed energy step for an activity (parent-confirmed only). */
export async function acceptChildChoiceEnergyProposal(
  accessToken: string,
  input: { conceptId: string; delta: number },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const delta = Math.max(-3, Math.min(3, Math.round(input.delta)));
  await db()
    .from("activity_concepts")
    .update({ energy_delta: delta, updated_at: new Date().toISOString(), updated_by: admin.userId })
    .eq("id", input.conceptId)
    .eq("family_id", admin.familyId);
  return { ok: true as const, delta };
}


/* -------------------------------------------------------------------- */
/* Spoonfeeding — micro-steps for the Kid View.                          */
/*                                                                      */
/* One round-trip for the whole family: the Kid View holds the steps of  */
/* every activity in memory (a handful of tiny rows) so tapping "show me */
/* how" is instant and works offline, exactly like the pictures.         */
/* -------------------------------------------------------------------- */
export type KidMicroStep = {
  id: string;
  conceptKey: string;
  label: string;
  stepPosition: number | null;
  /** The step's OWN timer. `null` means "use the parent's general timer". */
  seconds: number | null;
};

export type KidMicroStepsMap = {
  /** Keyed by the PARENT activity's concept key. */
  stepsByConceptKey: Record<string, KidMicroStep[]>;
  /**
   * Per parent: "off" | "on_request" | "always", the general timer, and
   * whether the steps turn their own page once that timer runs out.
   */
  modeByConceptKey: Record<
    string,
    { mode: string; seconds: number | null; handsOff: boolean }
  >;
};

export async function getKidMicroSteps(accessToken: string): Promise<KidMicroStepsMap> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = db();
  const { data: rows } = await client
    .from("activity_concepts")
    .select(
      "id, concept_key, label, parent_concept_id, step_position, micro_steps_mode, micro_step_seconds, micro_steps_hands_off",
    )
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);

  const all = (rows ?? []) as AnyClient[];
  const keyById = new Map<string, string>(all.map((row) => [row.id as string, row.concept_key as string]));

  const stepsByConceptKey: Record<string, KidMicroStep[]> = {};
  const modeByConceptKey: KidMicroStepsMap["modeByConceptKey"] = {};

  for (const row of all) {
    if (row.parent_concept_id) continue;
    modeByConceptKey[row.concept_key as string] = {
      mode: typeof row.micro_steps_mode === "string" ? row.micro_steps_mode : "off",
      seconds: typeof row.micro_step_seconds === "number" ? row.micro_step_seconds : null,
      handsOff: row.micro_steps_hands_off === true,
    };
  }

  for (const row of all) {
    const parentKey = row.parent_concept_id ? keyById.get(row.parent_concept_id as string) : null;
    if (!parentKey) continue;
    const list = stepsByConceptKey[parentKey] ?? (stepsByConceptKey[parentKey] = []);
    list.push({
      id: row.id as string,
      conceptKey: row.concept_key as string,
      label: row.label as string,
      stepPosition: typeof row.step_position === "number" ? row.step_position : null,
      seconds: typeof row.micro_step_seconds === "number" ? row.micro_step_seconds : null,
    });
  }
  for (const list of Object.values(stepsByConceptKey)) {
    list.sort((a, b) => {
      const ap = a.stepPosition ?? Number.MAX_SAFE_INTEGER;
      const bp = b.stepPosition ?? Number.MAX_SAFE_INTEGER;
      if (ap !== bp) return ap - bp;
      return a.label.localeCompare(b.label);
    });
  }

  return { stepsByConceptKey, modeByConceptKey };
}
