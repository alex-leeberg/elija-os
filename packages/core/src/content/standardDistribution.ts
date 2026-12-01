/**
 * standardDistribution — Stage 2 of "Founder curates, everyone benefits".
 *
 * Stage 1 (already shipped) made THEMES a subscription: curated images reach
 * every family without copying. Stage 2 closes the other half of the promise:
 * a NEW standard activity the founder releases must show up in families that
 * already exist, without touching anything they made their own.
 *
 * The rules are deliberately narrow, because this logic writes into other
 * people's accounts:
 *   - ADDITIVE ONLY. Never update, never retire, never re-parent an existing
 *     row. Label/prompt propagation already has its own reviewed path
 *     (`conceptScope`), and a family's own edits must survive forever.
 *   - Only keys the shared vocabulary marks canonical and not retired travel.
 *     A founder-local experiment stays local.
 *   - Micro-steps travel with their parent, and only if the parent will exist
 *     in the target. An orphan step is worse than a missing step.
 *   - A key the family once deleted stays deleted. A soft-deleted row is a
 *     decision, not an accident, so it is never resurrected.
 */

export type DistributableConcept = {
  id: string;
  concept_key: string;
  is_deleted?: boolean | null;
  parent_concept_id?: string | null;
  [column: string]: unknown;
};

export type DistributionTargetConcept = {
  concept_key: string;
  is_deleted?: boolean | null;
};

export type StandardDistributionPlan = {
  /** Parents first, then their micro-steps — insert order matters. */
  insert: DistributableConcept[];
  /** Steps whose parent is neither present nor inserted: intentionally skipped. */
  skippedOrphanKeys: string[];
  /** Keys the family deleted on purpose and that must stay gone. */
  respectedDeletionKeys: string[];
};

function isAlive(row: { is_deleted?: boolean | null }): boolean {
  return row.is_deleted !== true;
}

/**
 * Decide what a single existing family is missing from the founder's standard
 * catalogue. Pure: the caller does the reads and the writes.
 */
export function planStandardDistribution(input: {
  source: readonly DistributableConcept[];
  target: readonly DistributionTargetConcept[];
  /** Keys the shared registry marks as canonical standard vocabulary. */
  canonicalKeys: ReadonlySet<string>;
  /** Canonical keys that were retired again — they must not travel. */
  retiredKeys: ReadonlySet<string>;
}): StandardDistributionPlan {
  const sourceAlive = input.source.filter(isAlive);
  const sourceById = new Map(sourceAlive.map((row) => [row.id, row]));

  const targetAliveKeys = new Set(
    input.target.filter(isAlive).map((row) => row.concept_key),
  );
  const targetDeletedKeys = new Set(
    input.target.filter((row) => !isAlive(row)).map((row) => row.concept_key),
  );

  /** A parent is standard when the registry says so and it is not retired. */
  const isStandardParent = (row: DistributableConcept): boolean =>
    input.canonicalKeys.has(row.concept_key) && !input.retiredKeys.has(row.concept_key);

  const parents = sourceAlive.filter((row) => !row.parent_concept_id && isStandardParent(row));
  const steps = sourceAlive.filter((row) => Boolean(row.parent_concept_id));

  const respectedDeletionKeys: string[] = [];
  const insertParents: DistributableConcept[] = [];
  for (const row of parents) {
    if (targetAliveKeys.has(row.concept_key)) continue;
    if (targetDeletedKeys.has(row.concept_key)) {
      respectedDeletionKeys.push(row.concept_key);
      continue;
    }
    insertParents.push(row);
  }

  const willExistParentKeys = new Set<string>([
    ...targetAliveKeys,
    ...insertParents.map((row) => row.concept_key),
  ]);

  const insertSteps: DistributableConcept[] = [];
  const skippedOrphanKeys: string[] = [];
  for (const row of steps) {
    if (targetAliveKeys.has(row.concept_key)) continue;
    if (targetDeletedKeys.has(row.concept_key)) {
      respectedDeletionKeys.push(row.concept_key);
      continue;
    }
    const parent = row.parent_concept_id ? sourceById.get(row.parent_concept_id) : undefined;
    // Steps of a NON-standard parent never travel, and neither do steps whose
    // parent the target does not (and will not) have.
    if (!parent || !isStandardParent(parent) || !willExistParentKeys.has(parent.concept_key)) {
      skippedOrphanKeys.push(row.concept_key);
      continue;
    }
    insertSteps.push(row);
  }

  // Steps in `step_position` order so a fresh family sees them in the taught
  // sequence, not in database order.
  insertSteps.sort((a, b) => {
    const pa = typeof a.step_position === "number" ? a.step_position : 0;
    const pb = typeof b.step_position === "number" ? b.step_position : 0;
    return pa - pb;
  });

  return {
    insert: [...insertParents, ...insertSteps],
    skippedOrphanKeys,
    respectedDeletionKeys,
  };
}

/**
 * Families this road may drive into. Demo/sandbox/source tenants have their own
 * dedicated pipeline (`contentPublish`), so distributing into them twice would
 * fight that job.
 */
export function selectDistributionTargets(input: {
  operationalFamilyIds: readonly string[];
  excludeFamilyIds: readonly string[];
  /**
   * Families that already carry standard vocabulary (i.e. they were provisioned
   * on the billing path). A fresh sign-up gets an EMPTY tenant on purpose, so
   * distributing 58 standard activities into it would undo that promise.
   */
  provisionedFamilyIds: readonly string[];
}): { targets: string[]; skippedUnprovisioned: string[] } {
  const excluded = new Set(input.excludeFamilyIds);
  const provisioned = new Set(input.provisionedFamilyIds);
  const targets: string[] = [];
  const skippedUnprovisioned: string[] = [];
  for (const id of new Set(input.operationalFamilyIds)) {
    if (!id || excluded.has(id)) continue;
    if (provisioned.has(id)) targets.push(id);
    else skippedUnprovisioned.push(id);
  }
  return { targets, skippedUnprovisioned };
}

/** Per-family outcome of one distribution run (shared with the founder UI). */
export type FamilyDistributionResult = {
  familyId: string;
  familyName: string | null;
  inserted: number;
  parents: number;
  steps: number;
  skippedOrphans: number;
  respectedDeletions: number;
  newKeys: string[];
  warnings: string[];
};

export type StandardDistributionResult = {
  ranAt: string;
  /** Empty tenants deliberately left alone (never provisioned). */
  skippedUnprovisioned: number;
  dryRun: boolean;
  sourceFamilyId: string;
  standardKeys: number;
  families: FamilyDistributionResult[];
  totalInserted: number;
  ok: boolean;
  warnings: string[];
};
