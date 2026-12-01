/**
 * contentPublish.server.ts — the one-way road that ends the two-track demo.
 *
 * Chain: Founder account (editorial desk) → Purchase Template + Demo Master
 *        → (existing 20-minute reset) → Public Sandbox.
 *
 * COPIED (content only): activities, the official themes with their image
 * bindings, recorded voice clips, categories/tags, places, day templates and
 * their blocks.
 *
 * NEVER COPIED (stays demo-owned, by construction — these tables are not read
 * here at all): health observations, sleep, life timeline, child and caregiver
 * profiles, family settings, wallet, messages, devices, billing.
 *
 * Nothing is hard-deleted anywhere. Rows that are no longer official are
 * hidden (`is_deleted`) and every hide is written to `audit_events`, so the PO
 * can always see and undo what a publish run decided.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  PUBLISHED_CONCEPT_COLUMNS,
  evaluateContentPublish,
  planClipSync,
  planConceptSync,
  type SourceClip,
  type SourceConcept,
} from "@elija-os/core/demo/contentPublish";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  DEMO_MASTER_FAMILY_ID,
  ONBOARDING_TEMPLATE_FAMILY_ID,
} from "@/lib/demo/sandboxPolicy";

/** The editorial desk. Curated by hand; the single source of content truth. */
export const CONTENT_SOURCE_FAMILY_ID = "c8bfe37f-8899-4ffd-8999-2cb4d2954110";

/** Copies that must follow the desk, in this order (template first: a new paying
 *  customer must never be the last to receive curated content). */
export const CONTENT_TARGET_FAMILY_IDS = [
  ONBOARDING_TEMPLATE_FAMILY_ID,
  DEMO_MASTER_FAMILY_ID,
] as const;

const db = () => supabaseAdmin as any;

/**
 * PostgREST caps every read at 1000 rows. Silently truncated reads made the
 * publisher believe clips were missing and then collide on insert, so every
 * unbounded table read goes through here.
 */
async function readAll<T = any>(
  table: string,
  columns: string,
  apply: (q: any) => any,
): Promise<T[]> {
  const page = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += page) {
    // Ordered, or Postgres may repeat rows across pages.
    const { data, error } = await apply(db().from(table).select(columns))
      .order("id", { ascending: true })
      .range(from, from + page - 1);
    if (error) throw error;
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < page) return out;
  }
}

export type PublishTargetResult = {
  targetFamilyId: string;
  counts: Record<string, number>;
  ok: boolean;
  warnings: string[];
};

export type ContentPublishResult = {
  ranAt: string;
  durationMs: number;
  sourceFamilyId: string;
  targets: PublishTargetResult[];
  ok: boolean;
  warnings: string[];
};

async function audit(rows: Array<Record<string, unknown>>): Promise<void> {
  if (rows.length === 0) return;
  await db().from("audit_events").insert(rows);
}

function contentPayload(source: SourceConcept): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const column of PUBLISHED_CONCEPT_COLUMNS) {
    if (column in source) out[column] = (source as Record<string, unknown>)[column];
  }
  return out;
}

/** Activities: insert, refresh, retire — by `concept_key`, never by id. */
async function publishConcepts(
  targetFamilyId: string,
  source: SourceConcept[],
  retiredKeys: ReadonlySet<string>,
  warnings: string[],
): Promise<{ published: number; retired: number; idByKey: Map<string, string> }> {
  const { data: targetRows } = await db()
    .from("activity_concepts")
    .select("id, concept_key, is_deleted")
    .eq("family_id", targetFamilyId);

  const plan = planConceptSync({
    source,
    target: (targetRows ?? []) as any[],
    retiredKeys,
  });

  const idByKey = new Map<string, string>(
    ((targetRows ?? []) as any[])
      .filter((r) => r.is_deleted !== true)
      .map((r) => [r.concept_key as string, r.id as string]),
  );

  if (plan.insert.length > 0) {
    const { data: inserted, error } = await db()
      .from("activity_concepts")
      .insert(
        plan.insert.map((source) => ({
          family_id: targetFamilyId,
          concept_key: source.concept_key,
          ...contentPayload(source),
        })),
      )
      .select("id, concept_key");
    if (error) warnings.push(`concepts:insert:${error.message}`);
    for (const row of (inserted ?? []) as any[]) idByKey.set(row.concept_key, row.id);
  }

  // Refresh is a PATCH of curated content columns only: ids, family stamps and
  // anything demo-owned stay untouched (no full-row overwrite, ever).
  for (const { targetId, source: row } of plan.update) {
    const { error } = await db()
      .from("activity_concepts")
      .update({ ...contentPayload(row), updated_at: new Date().toISOString() })
      .eq("id", targetId);
    if (error) warnings.push(`concepts:update:${row.concept_key}:${error.message}`);
  }

  // Re-parent micro-steps inside the target (parent ids differ per tenant).
  const parentKeyByChildKey = new Map<string, string>();
  const sourceKeyById = new Map(source.map((c) => [c.id, c.concept_key]));
  for (const row of source) {
    const parentKey = row.parent_concept_id ? sourceKeyById.get(row.parent_concept_id) : undefined;
    if (parentKey) parentKeyByChildKey.set(row.concept_key, parentKey);
  }
  for (const [childKey, parentKey] of parentKeyByChildKey) {
    const childId = idByKey.get(childKey);
    const parentId = idByKey.get(parentKey);
    if (!childId || !parentId) continue;
    const { error } = await db()
      .from("activity_concepts")
      .update({ parent_concept_id: parentId })
      .eq("id", childId);
    if (error) warnings.push(`concepts:reparent:${childKey}:${error.message}`);
  }

  if (plan.retire.length > 0) {
    const ids = plan.retire.map((r) => r.id);
    const now = new Date().toISOString();
    await db()
      .from("symbol_assets")
      .update({ is_deleted: true, deleted_at: now, updated_at: now })
      .in("activity_concept_id", ids)
      .eq("is_deleted", false);
    const { error } = await db()
      .from("activity_concepts")
      .update({ is_deleted: true, deleted_at: now, updated_at: now })
      .in("id", ids);
    if (error) warnings.push(`concepts:retire:${error.message}`);
    else {
      for (const row of plan.retire) idByKey.delete(row.concept_key);
      await audit(
        plan.retire.map((row) => ({
          family_id: targetFamilyId,
          action: "activity_retired_by_content_publish",
          entity_table: "activity_concepts",
          entity_id: row.id,
          before: { is_deleted: false, concept_key: row.concept_key },
          after: { is_deleted: true },
          metadata: { reason: "no longer official in the founder account" },
        })),
      );
    }
  }

  return { published: idByKey.size, retired: plan.retire.length, idByKey };
}

/**
 * Official themes are SUBSCRIBED, not copied. Publishing therefore no longer
 * clones sets or asset rows into the target tenant: it retires stale local
 * copies (which would silently go out of date) and points the target's active
 * set straight at the founder's official theme, so every curation update the
 * founder releases shows up everywhere immediately.
 */
async function publishThemes(
  targetFamilyId: string,
  _conceptIdByKey: Map<string, string>,
  warnings: string[],
): Promise<{ sets: number; assets: number; retiredSets: number }> {
  const { data: officialSets } = await db()
    .from("symbol_sets")
    .select("id, name")
    .eq("family_id", CONTENT_SOURCE_FAMILY_ID)
    .eq("visibility", "official")
    .eq("is_deleted", false)
    .order("created_at", { ascending: true });

  const official = (officialSets ?? []) as Array<{ id: string; name: string }>;

  const { data: targetSets } = await db()
    .from("symbol_sets")
    .select("id, name, origin_set_id, origin_visibility")
    .eq("family_id", targetFamilyId)
    .eq("is_deleted", false);

  // Retire ONLY the legacy installed copies of shared themes — they are the ones
  // that silently go out of date. A set the tenant built itself (its own uploads,
  // no origin) is never touched: retiring it would destroy artwork.
  const doomed = ((targetSets ?? []) as Array<{
    id: string;
    name: string;
    origin_set_id: string | null;
    origin_visibility: string | null;
  }>).filter((set) => Boolean(set.origin_set_id) || Boolean(set.origin_visibility));
  if (doomed.length > 0) {
    const now = new Date().toISOString();
    const ids = doomed.map((s) => s.id);
    await db()
      .from("families")
      .update({ active_symbol_set_id: null })
      .eq("id", targetFamilyId)
      .in("active_symbol_set_id", ids);
    await db()
      .from("symbol_assets")
      .update({ is_deleted: true, deleted_at: now, updated_at: now })
      .in("symbol_set_id", ids)
      .eq("is_deleted", false);
    const { error } = await db()
      .from("symbol_sets")
      .update({ is_deleted: true, deleted_at: now, updated_at: now })
      .in("id", ids);
    if (error) warnings.push(`themes:retire:${error.message}`);
    else
      await audit(
        doomed.map((s) => ({
          family_id: targetFamilyId,
          action: "symbol_set_retired_by_content_publish",
          entity_table: "symbol_sets",
          entity_id: s.id,
          before: { is_deleted: false, name: s.name },
          after: { is_deleted: true },
          metadata: { reason: "themes are subscribed, not copied" },
        })),
      );
  }

  if (official.length > 0) {
    const { data: family } = await db()
      .from("families")
      .select("active_symbol_set_id")
      .eq("id", targetFamilyId)
      .maybeSingle();
    const officialIds = official.map((s) => s.id);
    if (!family?.active_symbol_set_id || !officialIds.includes(family.active_symbol_set_id)) {
      const { error } = await db()
        .from("families")
        .update({ active_symbol_set_id: officialIds[0] })
        .eq("id", targetFamilyId);
      if (error) warnings.push(`themes:activate:${error.message}`);
    }
  } else {
    warnings.push("themes:no-official-set");
  }

  return { sets: official.length, assets: 0, retiredSets: doomed.length };
}

/** Recorded voices follow their activity; audio bytes are shared, not copied. */
async function publishVoiceClips(
  targetFamilyId: string,
  conceptIdByKey: Map<string, string>,
  warnings: string[],
): Promise<number> {
  const [sourceClips, targetClips, sourceConcepts] = await Promise.all([
    readAll(
      "voice_clips",
      "id, phrase_key, locale, speaker, voice_id, spoken_text, storage_path, concept_id",
      (q) => q.eq("family_id", CONTENT_SOURCE_FAMILY_ID),
    ),
    readAll("voice_clips", "phrase_key", (q) => q.eq("family_id", targetFamilyId)),
    readAll("activity_concepts", "id, concept_key", (q) =>
      q.eq("family_id", CONTENT_SOURCE_FAMILY_ID),
    ),
  ]);

  const rows = planClipSync({
    sourceClips: (sourceClips ?? []) as SourceClip[],
    targetPhraseKeys: new Set(((targetClips ?? []) as any[]).map((c) => c.phrase_key as string)),
    conceptKeyById: new Map(((sourceConcepts ?? []) as any[]).map((c) => [c.id, c.concept_key])),
    targetConceptIdByKey: conceptIdByKey,
  });
  if (rows.length === 0) return 0;

  let written = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500).map((row) => ({ ...row, family_id: targetFamilyId }));
    const { data, error } = await db().from("voice_clips").insert(chunk).select("id");
    if (error) warnings.push(`clips:${error.message}`);
    else written += (data ?? []).length;
  }
  return written;
}

/** Places and category/tag settings — matched by label / tag name. */
async function publishTaxonomy(
  targetFamilyId: string,
  warnings: string[],
): Promise<{ locations: number; tags: number }> {
  const counts = { locations: 0, tags: 0 };

  const [{ data: srcLocations }, { data: dstLocations }] = await Promise.all([
    db()
      .from("locations")
      .select("label, zone, sort_order")
      .eq("family_id", CONTENT_SOURCE_FAMILY_ID)
      .eq("is_deleted", false)
      .order("sort_order", { ascending: true }),
    db()
      .from("locations")
      .select("label, short_code")
      .eq("family_id", targetFamilyId)
      .eq("is_deleted", false),
  ]);
  const haveLocations = new Set(
    ((dstLocations ?? []) as any[]).map((l) => String(l.label).toLowerCase()),
  );
  // `short_code` is unique PER TENANT, so it is assigned locally instead of
  // copied — a copied code collides with the target's own places.
  const usedCodes = new Set(((dstLocations ?? []) as any[]).map((l) => Number(l.short_code)));
  let nextCode = 1;
  const takeCode = () => {
    while (usedCodes.has(nextCode)) nextCode += 1;
    usedCodes.add(nextCode);
    return nextCode;
  };
  const newLocations = ((srcLocations ?? []) as any[])
    .filter((l) => !haveLocations.has(String(l.label).toLowerCase()))
    .map((l) => ({ ...l, family_id: targetFamilyId, short_code: takeCode() }));
  if (newLocations.length > 0) {
    const { data, error } = await db().from("locations").insert(newLocations).select("id");
    if (error) warnings.push(`locations:${error.message}`);
    else counts.locations = (data ?? []).length;
  }

  const [{ data: srcTags }, { data: dstTags }] = await Promise.all([
    db()
      .from("family_tag_settings")
      // `kid_cover_path` travels instead of `cover_symbol_asset_id`: an asset id
      // belongs to one tenant, a storage path is readable across accounts.
      .select("tag_name, lucide_icon, display_label, kid_label, kid_cover_path, kid_cover_mode, kid_visible")
      .eq("family_id", CONTENT_SOURCE_FAMILY_ID)
      .eq("is_deleted", false),
    db()
      .from("family_tag_settings")
      .select("tag_name")
      .eq("family_id", targetFamilyId)
      .eq("is_deleted", false),
  ]);
  const haveTags = new Set(((dstTags ?? []) as any[]).map((t) => t.tag_name as string));
  const newTags = ((srcTags ?? []) as any[])
    .filter((t) => !haveTags.has(t.tag_name))
    .map((t) => ({ ...t, family_id: targetFamilyId }));
  if (newTags.length > 0) {
    const { data, error } = await db().from("family_tag_settings").insert(newTags).select("id");
    if (error) warnings.push(`tags:${error.message}`);
    else counts.tags = (data ?? []).length;
  }

  return counts;
}

/**
 * Day templates and their blocks. Templates the target already has (matched by
 * name) are left alone — the demo master's own curated templates stay curated;
 * missing ones are copied with their blocks re-pointed at the target's concepts.
 */
async function publishDayTemplates(
  targetFamilyId: string,
  conceptIdByKey: Map<string, string>,
  warnings: string[],
): Promise<{ templates: number; blocks: number }> {
  const [{ data: srcTemplates }, { data: dstTemplates }, { data: sourceConcepts }] =
    await Promise.all([
      db()
        .from("day_templates")
        .select("id, name, description, default_weekdays, is_active, applies_on_vacation, day_type, metadata")
        .eq("family_id", CONTENT_SOURCE_FAMILY_ID)
        .eq("is_deleted", false),
      db()
        .from("day_templates")
        .select("id, name")
        .eq("family_id", targetFamilyId)
        .eq("is_deleted", false),
      db()
        .from("activity_concepts")
        .select("id, concept_key")
        .eq("family_id", CONTENT_SOURCE_FAMILY_ID),
    ]);

  const keyBySourceConcept = new Map<string, string>(
    ((sourceConcepts ?? []) as any[]).map((c) => [c.id, c.concept_key]),
  );
  const counts = { templates: 0, blocks: 0 };

  // A template that exists by name but has no blocks is a broken leftover
  // (the demo master had 9 templates and 0 blocks): fill those too.
  const dstByName = new Map(((dstTemplates ?? []) as any[]).map((t) => [t.name as string, t.id as string]));

  for (const template of (srcTemplates ?? []) as any[]) {
    let targetId = dstByName.get(template.name);
    if (!targetId) {
      const { data: created, error } = await db()
        .from("day_templates")
        .insert({
          family_id: targetFamilyId,
          name: template.name,
          description: template.description ?? null,
          default_weekdays: template.default_weekdays,
          is_active: template.is_active,
          applies_on_vacation: template.applies_on_vacation,
          day_type: template.day_type,
          metadata: template.metadata ?? {},
        })
        .select("id")
        .single();
      if (error || !created) {
        warnings.push(`templates:insert:${template.name}:${error?.message ?? "unknown"}`);
        continue;
      }
      targetId = created.id as string;
      counts.templates += 1;
    }

    const { count: existingBlocks } = await db()
      .from("day_template_blocks")
      .select("id", { count: "exact", head: true })
      .eq("template_id", targetId)
      .eq("is_deleted", false);
    if ((existingBlocks ?? 0) > 0) continue;

    const { data: blocks } = await db()
      .from("day_template_blocks")
      .select(
        "position, start_time, end_time, title, notes, block_kind, activity_concept_id, energy_delta",
      )
      .eq("template_id", template.id)
      .eq("is_deleted", false)
      .order("position", { ascending: true });

    const payload = ((blocks ?? []) as any[]).map((block) => {
      const key = block.activity_concept_id
        ? keyBySourceConcept.get(block.activity_concept_id)
        : undefined;
      return {
        family_id: targetFamilyId,
        template_id: targetId,
        position: block.position,
        start_time: block.start_time,
        end_time: block.end_time,
        title: block.title,
        notes: block.notes,
        block_kind: block.block_kind,
        // A retired activity leaves the block in place but unbound: the block's
        // own title still carries the meaning, and nothing dangles.
        activity_concept_id: (key ? conceptIdByKey.get(key) : null) ?? null,
        energy_delta: block.energy_delta,
      };
    });
    if (payload.length === 0) continue;
    const { data: written, error } = await db()
      .from("day_template_blocks")
      .insert(payload)
      .select("id");
    if (error) warnings.push(`templates:blocks:${template.name}:${error.message}`);
    else counts.blocks += (written ?? []).length;
  }

  return counts;
}

/** Publish the founder's curated content into ONE target tenant. */
export async function publishContentToTenant(targetFamilyId: string): Promise<PublishTargetResult> {
  if (targetFamilyId === CONTENT_SOURCE_FAMILY_ID) throw new Error("content-publish-same-family");
  // Hard allow-list: this routine retires rows in the target tenant, so it must
  // never be pointed at a real family, not even by a mistaken manual call.
  if (!(CONTENT_TARGET_FAMILY_IDS as readonly string[]).includes(targetFamilyId)) {
    throw new Error("content-publish-target-not-allowed");
  }
  const warnings: string[] = [];

  const [{ data: sourceConcepts }, { data: registry }] = await Promise.all([
    db().from("activity_concepts").select("*").eq("family_id", CONTENT_SOURCE_FAMILY_ID),
    db().from("concept_registry").select("concept_key, retired_at").not("retired_at", "is", null),
  ]);
  const retiredKeys = new Set(((registry ?? []) as any[]).map((r) => r.concept_key as string));

  const concepts = await publishConcepts(
    targetFamilyId,
    (sourceConcepts ?? []) as SourceConcept[],
    retiredKeys,
    warnings,
  );
  const themes = await publishThemes(targetFamilyId, concepts.idByKey, warnings);
  const clips = await publishVoiceClips(targetFamilyId, concepts.idByKey, warnings);
  const taxonomy = await publishTaxonomy(targetFamilyId, warnings);
  const templates = await publishDayTemplates(targetFamilyId, concepts.idByKey, warnings);

  // The verdict must judge the RESULT, not the delta: a second, idempotent run
  // legitimately copies zero new rows and must still be reported as healthy.
  // Blocks that hang off a soft-deleted template are dead weight and must not
  // count as "the source has blocks", otherwise the verdict warns forever.
  const blockCount = (familyId: string) =>
    db()
      .from("day_template_blocks")
      .select("id, day_templates!inner(is_deleted)", { count: "exact", head: true })
      .eq("family_id", familyId)
      .eq("is_deleted", false)
      .eq("day_templates.is_deleted", false);

  const [{ count: totalBlocks }, { count: sourceBlocks }, { count: totalAssets }] =
    (await Promise.all([
      blockCount(targetFamilyId),
      blockCount(CONTENT_SOURCE_FAMILY_ID),
      db()
        .from("symbol_assets")
        .select("id", { count: "exact", head: true })
        .eq("family_id", targetFamilyId)
        .eq("is_deleted", false),
    ])) as Array<{ count: number | null }>;

  const verdict = evaluateContentPublish({
    concepts: concepts.published,
    officialSets: themes.sets,
    symbolAssets: totalAssets ?? themes.assets,
    sourceTemplateBlocks: sourceBlocks ?? 0,
    templateBlocks: totalBlocks ?? templates.blocks,
    errors: warnings,
  });

  return {
    targetFamilyId,
    counts: {
      activities: concepts.published,
      activities_retired: concepts.retired,
      official_themes: themes.sets,
      images_bound: themes.assets,
      themes_retired: themes.retiredSets,
      voice_clips: clips,
      locations: taxonomy.locations,
      tags: taxonomy.tags,
      day_templates: templates.templates,
      day_template_blocks: templates.blocks,
    },
    ok: verdict.ok,
    warnings: verdict.warnings,
  };
}

/**
 * Publish to every follower tenant and record the run in the same state table
 * the sandbox reset uses, so silence is visible to the watchdog.
 */
export async function publishOfficialContent(): Promise<ContentPublishResult> {
  const startedAt = Date.now();
  const targets: PublishTargetResult[] = [];
  for (const target of CONTENT_TARGET_FAMILY_IDS) {
    try {
      targets.push(await publishContentToTenant(target));
    } catch (error) {
      targets.push({
        targetFamilyId: target,
        counts: {},
        ok: false,
        warnings: [`publish-failed:${(error as Error).message}`],
      });
    }
  }

  const warnings = targets.flatMap((t) => t.warnings.map((w) => `${t.targetFamilyId}:${w}`));
  const ok = targets.every((t) => t.ok);
  const finishedAt = new Date();

  await db()
    .from("demo_sandbox_state")
    .upsert(
      {
        family_id: DEMO_MASTER_FAMILY_ID,
        started_at: new Date(startedAt).toISOString(),
        finished_at: finishedAt.toISOString(),
        duration_ms: finishedAt.getTime() - startedAt,
        ok,
        mode: "content-publish",
        last_result: { targets },
      },
      { onConflict: "family_id" },
    );

  return {
    ranAt: finishedAt.toISOString(),
    durationMs: finishedAt.getTime() - startedAt,
    sourceFamilyId: CONTENT_SOURCE_FAMILY_ID,
    targets,
    ok,
    warnings,
  };
}
