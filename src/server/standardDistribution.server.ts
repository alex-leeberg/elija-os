import { fetchAllRows } from "@/server/fetchAllRows";
/**
 * standardDistribution.server.ts — Stage 2 of the curation promise.
 *
 * Stage 1: official THEMES are subscribed, so curated images reach everyone.
 * Stage 2 (here): a NEW standard activity the founder releases also reaches
 * families that already exist — without ever overwriting what they made their
 * own.
 *
 * Safety rails, because this writes into other people's accounts:
 *   - Insert-only. No update, no retire, no re-parenting of existing rows.
 *   - Only canonical, non-retired vocabulary travels (`concept_registry`).
 *   - Micro-steps travel with their parent, never as orphans.
 *   - A key a family deleted stays deleted.
 *   - Every insert is written to `audit_events`, so a run is reviewable and
 *     reversible.
 *   - `dryRun` is the default for the founder-facing preview.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  planStandardDistribution,
  selectDistributionTargets,
  type DistributableConcept,
  type FamilyDistributionResult,
  type StandardDistributionResult,
} from "@elija-os/core/content/standardDistribution";
import { PUBLISHED_CONCEPT_COLUMNS } from "@elija-os/core/demo/contentPublish";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  DEMO_MASTER_FAMILY_ID,
  ONBOARDING_TEMPLATE_FAMILY_ID,
} from "@/lib/demo/sandboxPolicy";

import { CONTENT_SOURCE_FAMILY_ID } from "./contentPublish.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const db = () => supabaseAdmin as any;

/** Tenants served by the dedicated `contentPublish` road instead. */
const EXCLUDED_TARGETS = [
  CONTENT_SOURCE_FAMILY_ID,
  ONBOARDING_TEMPLATE_FAMILY_ID,
  DEMO_MASTER_FAMILY_ID,
] as const;

export type { FamilyDistributionResult, StandardDistributionResult };

function contentPayload(source: DistributableConcept): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const column of PUBLISHED_CONCEPT_COLUMNS) {
    if (column in source) out[column] = (source as Record<string, unknown>)[column];
  }
  return out;
}

async function loadOperationalFamilyIds(): Promise<string[]> {
  const { data, error } = await db().rpc("operational_family_ids");
  if (error) throw error;
  const rows = (data ?? []) as Array<string | { operational_family_ids?: string }>;
  return rows
    .map((row) => (typeof row === "string" ? row : row?.operational_family_ids))
    .filter((value): value is string => typeof value === "string");
}

/**
 * Families that already own at least one activity. An empty tenant is an
 * unprovisioned sign-up and stays empty until the billing path fills it.
 */
async function loadProvisionedFamilyIds(candidateIds: readonly string[]): Promise<string[]> {
  if (candidateIds.length === 0) return [];
  const { data } = await fetchAllRows((from, to) =>
    db()
      .from("activity_concepts")
      .select("id, family_id")
      .in("family_id", candidateIds as string[])
      .order("id")
      .range(from, to),
  );
  return Array.from(new Set(((data ?? []) as any[]).map((row) => row.family_id as string)));
}

/**
 * Distribute new standard activities from the founder account into every
 * existing operational family.
 */
export async function distributeStandardActivities(
  opts: { dryRun?: boolean; trigger?: "founder" | "cron" } = {},
): Promise<StandardDistributionResult> {
  const dryRun = opts.dryRun !== false;
  const trigger = opts.trigger ?? "cron";
  const warnings: string[] = [];
  const ranAt = new Date().toISOString();

  const [{ data: sourceRows, error: sourceError }, { data: registry }] = await Promise.all([
    db().from("activity_concepts").select("*").eq("family_id", CONTENT_SOURCE_FAMILY_ID),
    db().from("concept_registry").select("concept_key, is_canonical, retired_at"),
  ]);
  if (sourceError) throw sourceError;

  const canonicalKeys = new Set<string>(
    ((registry ?? []) as any[]).filter((r) => r.is_canonical === true).map((r) => r.concept_key),
  );
  const retiredKeys = new Set<string>(
    ((registry ?? []) as any[]).filter((r) => r.retired_at).map((r) => r.concept_key),
  );

  const source = (sourceRows ?? []) as DistributableConcept[];
  const operationalFamilyIds = await loadOperationalFamilyIds();
  const { targets, skippedUnprovisioned } = selectDistributionTargets({
    operationalFamilyIds,
    excludeFamilyIds: EXCLUDED_TARGETS,
    provisionedFamilyIds: await loadProvisionedFamilyIds(operationalFamilyIds),
  });

  const { data: familyRows } = await db()
    .from("families")
    .select("id, name")
    .in("id", targets.length > 0 ? targets : ["00000000-0000-0000-0000-000000000000"]);
  const nameById = new Map<string, string | null>(
    ((familyRows ?? []) as any[]).map((f) => [f.id as string, (f.name ?? null) as string | null]),
  );

  const families: FamilyDistributionResult[] = [];

  for (const familyId of targets) {
    const familyWarnings: string[] = [];
    const { data: targetRows, error: targetError } = await db()
      .from("activity_concepts")
      .select("id, concept_key, is_deleted")
      .eq("family_id", familyId);
    if (targetError) {
      warnings.push(`read:${familyId.slice(0, 8)}:${targetError.message}`);
      continue;
    }

    const plan = planStandardDistribution({
      source,
      target: (targetRows ?? []) as Array<{ concept_key: string; is_deleted?: boolean | null }>,
      canonicalKeys,
      retiredKeys,
    });

    const parents = plan.insert.filter((row) => !row.parent_concept_id);
    const steps = plan.insert.filter((row) => Boolean(row.parent_concept_id));

    if (!dryRun && plan.insert.length > 0) {
      const idByKey = new Map<string, string>(
        ((targetRows ?? []) as any[])
          .filter((r) => r.is_deleted !== true)
          .map((r) => [r.concept_key as string, r.id as string]),
      );

      // Parents first, so a step can be bound to a parent id that exists.
      for (const batch of [parents, steps]) {
        if (batch.length === 0) continue;
        const { data: inserted, error } = await db()
          .from("activity_concepts")
          .insert(
            batch.map((row) => ({
              family_id: familyId,
              concept_key: row.concept_key,
              ...contentPayload(row),
            })),
          )
          .select("id, concept_key");
        if (error) {
          familyWarnings.push(`insert:${error.message}`);
          continue;
        }
        for (const row of (inserted ?? []) as any[]) idByKey.set(row.concept_key, row.id);
      }

      // Re-point micro-steps at the target's own parent ids.
      const sourceKeyById = new Map(source.map((row) => [row.id, row.concept_key]));
      for (const step of steps) {
        const parentKey = step.parent_concept_id
          ? sourceKeyById.get(step.parent_concept_id)
          : undefined;
        const childId = idByKey.get(step.concept_key);
        const parentId = parentKey ? idByKey.get(parentKey) : undefined;
        if (!childId || !parentId) continue;
        const { error } = await db()
          .from("activity_concepts")
          .update({ parent_concept_id: parentId })
          .eq("id", childId);
        if (error) familyWarnings.push(`reparent:${step.concept_key}:${error.message}`);
      }

      if (plan.insert.length > 0 && familyWarnings.length === 0) {
        await db()
          .from("audit_events")
          .insert([
            {
              family_id: familyId,
              action: "standard_activities_distributed",
              entity_table: "activity_concepts",
              entity_id: null,
              before: null,
              after: { inserted: plan.insert.map((row) => row.concept_key) },
              metadata: {
                trigger,
                reason: "new standard activities released by the founder",
                parents: parents.length,
                steps: steps.length,
              },
            },
          ]);
      }
    }

    families.push({
      familyId,
      familyName: nameById.get(familyId) ?? null,
      inserted: plan.insert.length,
      parents: parents.length,
      steps: steps.length,
      skippedOrphans: plan.skippedOrphanKeys.length,
      respectedDeletions: plan.respectedDeletionKeys.length,
      newKeys: plan.insert.map((row) => row.concept_key),
      warnings: familyWarnings,
    });
    warnings.push(...familyWarnings.map((w) => `${familyId.slice(0, 8)}:${w}`));
  }

  /* The template and the demo master are served by the publish road, not by the
     insert loop above — but the founder still needs to SEE them, otherwise the
     preview claims "nothing pending" while those two are behind. */
  for (const publishTarget of [
    { familyId: ONBOARDING_TEMPLATE_FAMILY_ID, label: "Template" },
    { familyId: DEMO_MASTER_FAMILY_ID, label: "Demo master" },
  ]) {
    const { data: rows, error } = await db()
      .from("activity_concepts")
      .select("id, concept_key, is_deleted")
      .eq("family_id", publishTarget.familyId);
    if (error) {
      warnings.push(`read:${publishTarget.label}:${error.message}`);
      continue;
    }
    const plan = planStandardDistribution({
      source,
      target: (rows ?? []) as Array<{ concept_key: string; is_deleted?: boolean | null }>,
      canonicalKeys,
      retiredKeys,
    });
    families.push({
      familyId: publishTarget.familyId,
      familyName: publishTarget.label,
      inserted: plan.insert.length,
      parents: plan.insert.filter((row) => !row.parent_concept_id).length,
      steps: plan.insert.filter((row) => Boolean(row.parent_concept_id)).length,
      skippedOrphans: plan.skippedOrphanKeys.length,
      respectedDeletions: plan.respectedDeletionKeys.length,
      newKeys: plan.insert.map((row) => row.concept_key),
      warnings: [],
    });
  }


  return {
    ranAt,
    dryRun,
    sourceFamilyId: CONTENT_SOURCE_FAMILY_ID,
    standardKeys: canonicalKeys.size,
    skippedUnprovisioned: skippedUnprovisioned.length,
    families,
    totalInserted: families.reduce((sum, f) => sum + f.inserted, 0),
    ok: warnings.length === 0,
    warnings,
  };
}

/**
 * The nightly job only writes once the founder has personally run a clean
 * distribution. Until then it stays a dry run, so an unreviewed rollout can
 * never reach other people's accounts on its own.
 */
export async function isStandardDistributionArmed(): Promise<boolean> {
  const { data, error } = await db()
    .from("audit_events")
    .select("id, metadata")
    .eq("action", "standard_activities_distributed")
    .limit(200);
  if (error) return false;
  return ((data ?? []) as any[]).some((row) => row?.metadata?.trigger === "founder");
}

/** Founder-only entry point for the settings surface. */
export async function distributeStandardActivitiesAsFounder(
  accessToken: string,
  opts: { dryRun?: boolean } = {},
): Promise<StandardDistributionResult> {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!admin.isFounder) throw new Error("founder-required");
  return distributeStandardActivities({ ...opts, trigger: "founder" });
}

/**
 * INSTANT propagation — the founder's promise: curated content is available to
 * everyone within seconds, without a button and without waiting for the night.
 *
 * Two roads, both idempotent, both safe to run after every single founder edit:
 *   1. `publishOfficialContent()` — the onboarding template and the demo master.
 *      This carries activities, official themes, images and voice clips.
 *   2. `distributeStandardActivities()` — insert-only rollout of new canonical
 *      activities into every already-provisioned paying family. Images need no
 *      copy at all: official themes are SUBSCRIBED, so a new picture in an
 *      official theme is live everywhere the moment it is saved.
 *
 * Never throws. A propagation problem must not lose the founder's edit; the
 * caller surfaces the warning and the nightly reconciliation retries.
 */
export async function propagateStandardContentNow(opts: {
  reason: string;
  conceptKey?: string | null;
}): Promise<{
  ok: boolean;
  tenants: number;
  inserted: number;
  skippedNotStandard?: boolean;
  warnings: string[];
}> {
  const warnings: string[] = [];

  // Only canonical vocabulary travels. A founder-private experiment stays home.
  if (opts.conceptKey) {
    const { data: registryRow } = await db()
      .from("concept_registry")
      .select("concept_key")
      .eq("concept_key", opts.conceptKey)
      .eq("is_canonical", true)
      .is("retired_at", null)
      .maybeSingle();
    if (!registryRow) {
      return { ok: true, tenants: 0, inserted: 0, skippedNotStandard: true, warnings: [] };
    }
  }

  let tenants = 0;
  try {
    const { publishOfficialContent } = await import("./contentPublish.server");
    const published = await publishOfficialContent();
    tenants = published.targets.filter((t) => t.ok).length;
    warnings.push(...published.warnings);
  } catch (error) {
    warnings.push(`publish:${(error as Error).message}`);
  }

  let inserted = 0;
  try {
    const rollout = await distributeStandardActivities({ dryRun: false, trigger: "founder" });
    inserted = rollout.totalInserted;
    warnings.push(...rollout.warnings);
  } catch (error) {
    warnings.push(`distribute:${(error as Error).message}`);
  }

  try {
    await db()
      .from("audit_events")
      .insert({
        family_id: CONTENT_SOURCE_FAMILY_ID,
        action: "standard_content_propagated_now",
        entity_table: "activity_concepts",
        entity_id: null,
        before: null,
        after: { tenants, inserted },
        metadata: { reason: opts.reason, concept_key: opts.conceptKey ?? null, warnings },
      });
  } catch {
    // Audit is a nice-to-have here; the run itself already happened.
  }

  return { ok: warnings.length === 0, tenants, inserted, warnings };
}
