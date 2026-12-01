/**
 * conceptScope.ts — the state machine behind "Standard activity" vs
 * "Own activity".
 *
 * An activity concept lives in two places: the tenant's own
 * `activity_concepts` row, and (optionally) the global vocabulary
 * `concept_registry`. Only concepts in the vocabulary can ever leave a tenant
 * (theme packs, community store). Until now that membership was read-only —
 * this module defines who may change it, and what happens in between.
 *
 * Pure on purpose: the same rules run in the server function (authoritative)
 * and in the UI (which button to show), so the two can never disagree.
 */

export type ConceptScopeStatus =
  /** Family-only vocabulary. Never shared. */
  | "private"
  /** A family asked for promotion; waiting for founder review. */
  | "pending_promote"
  /** A founder-standard concept whose retirement was requested. */
  | "pending_retire"
  /** Part of the canonical vocabulary — shareable. */
  | "standard"
  /** Was standard, taken back to private. Copies stay, sharing ends. */
  | "retired";

export type ConceptScopeRole = "founder" | "family_admin" | "member";

export type ConceptScopeState = {
  /** `concept_registry.is_canonical` for this key. */
  isCanonical: boolean;
  /** `concept_registry.retired_at` — set means sharing has been withdrawn. */
  retiredAt?: string | null;
  /** Kind of the family's own open request, if any. */
  openRequestKind?: "promote" | "retire" | null;
};

export function resolveConceptScopeStatus(state: ConceptScopeState): ConceptScopeStatus {
  const retired = !!state.retiredAt;
  if (state.isCanonical && !retired) {
    return state.openRequestKind === "retire" ? "pending_retire" : "standard";
  }
  if (retired) return "retired";
  if (state.openRequestKind === "promote") return "pending_promote";
  return "private";
}

/** Everything a surface can offer for a concept. */
export type ConceptScopeAction =
  /** Founder: flip straight to canonical. */
  | "make_standard"
  /** Founder: take a standard concept back to private. */
  | "make_private"
  /** Family admin: ask for the concept to become standard. */
  | "propose_standard"
  /** Family admin: ask for their own standard concept to be taken back. */
  | "request_retire"
  /** Family admin: take that request back. */
  | "withdraw_proposal";

export type ConceptScopeContext = {
  /**
   * True when this family introduced the key (`concept_registry.origin_family_id`).
   * Only the family that gave a concept to everybody may ask for it back.
   */
  isOrigin?: boolean;
};

export function availableConceptScopeActions(
  status: ConceptScopeStatus,
  role: ConceptScopeRole,
  context: ConceptScopeContext = {},
): ConceptScopeAction[] {
  if (role === "member") return [];

  if (role === "founder") {
    switch (status) {
      case "standard":
      case "pending_retire":
        return ["make_private"];
      case "pending_promote":
        return ["make_standard"];
      default:
        return ["make_standard"];
    }
  }

  // Family admin — proposal flow only, never a direct vocabulary write.
  switch (status) {
    case "private":
    case "retired":
      return ["propose_standard"];
    case "pending_promote":
    case "pending_retire":
      return ["withdraw_proposal"];
    default:
      // Standard: the origin family may ask for its concept back; everybody
      // else cannot unshare vocabulary they did not contribute.
      return context.isOrigin ? ["request_retire"] : [];
  }
}

export function isShareableScope(state: ConceptScopeState): boolean {
  return resolveConceptScopeStatus(state) === "standard" ||
    resolveConceptScopeStatus(state) === "pending_retire";
}

/* ------------------------------------------------------------------ *
 * Founder edits: gentle propagation
 * ------------------------------------------------------------------ */

/** Fields a founder edit may push down to tenant copies. */
export type PropagatableField = "label" | "activity_prompt" | "tags" | "child_choice_mode";

export const PROPAGATABLE_FIELDS: PropagatableField[] = ["label", "activity_prompt", "tags", "child_choice_mode"];

/**
 * A tenant copy keeps any field it edited itself. `field_overrides` is the
 * per-field record maintained by the DB trigger.
 */
export function propagatableFields(
  overrides: Record<string, unknown> | null | undefined,
  requested: readonly PropagatableField[] = PROPAGATABLE_FIELDS,
): PropagatableField[] {
  return requested.filter((field) => overrides?.[field] !== true);
}

export type PropagationOutcome = {
  updated: number;
  skipped: number;
};

/**
 * Decide, per tenant row, whether the propagated edit touches anything at all.
 * Rows where every requested field is locally owned count as skipped so the
 * founder gets an honest report instead of a silent no-op.
 */
export function planPropagation(
  rows: ReadonlyArray<{ fieldOverrides?: Record<string, unknown> | null }>,
  requested: readonly PropagatableField[] = PROPAGATABLE_FIELDS,
): { targets: number[]; outcome: PropagationOutcome } {
  const targets: number[] = [];
  let skipped = 0;
  rows.forEach((row, index) => {
    if (propagatableFields(row.fieldOverrides, requested).length > 0) targets.push(index);
    else skipped += 1;
  });
  return { targets, outcome: { updated: targets.length, skipped } };
}

/* ------------------------------------------------------------------ *
 * Energy: family physiology always wins
 * ------------------------------------------------------------------ */

export type EnergyValues = {
  energyImpact: "charge" | "drain" | "neutral" | null;
  energyDelta: number | null;
};

/**
 * The standard vocabulary only ever *suggests* energy. A family that set its
 * own rating (recorded as the `energy` override) keeps it, forever.
 */
export function resolveEnergyForConcept(
  family: EnergyValues,
  standard: EnergyValues | null,
  overrides?: Record<string, unknown> | null,
): EnergyValues {
  if (overrides?.["energy"] === true) return family;
  if (family.energyImpact || typeof family.energyDelta === "number") return family;
  return standard ?? family;
}
