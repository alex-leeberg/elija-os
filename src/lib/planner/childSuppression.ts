/**
 * Suppression tombstones for routine children.
 *
 * When a user explicitly deletes a routine child (e.g. "Brush teeth" inside
 * the "Morning Routine" plate), we record the child's concept_key on the
 * PARENT's metadata under `suppressed_child_concept_keys`. Any subsequent
 * backbone re-instantiation (template hard overwrite, push-to-future)
 * MUST consult this list and skip those children, otherwise the AI keeps
 * resurrecting deleted concepts on every tick → "ghost deletion" bug.
 *
 * Pure module, no I/O — fully unit-tested.
 */

export type SuppressionMetadata = Record<string, unknown> & {
  suppressed_child_concept_keys?: unknown;
};

/** Read the suppression list off a metadata blob, defensively. */
export function readSuppressedChildConceptKeys(
  metadata: SuppressionMetadata | null | undefined,
): string[] {
  if (!metadata) return [];
  const raw = (metadata as Record<string, unknown>).suppressed_child_concept_keys;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => v.trim());
}

/**
 * Merge a single concept_key into the parent's suppression list. Idempotent:
 * the returned array is deduplicated and sorted, and the original metadata
 * object is NOT mutated. Returns a new metadata object preserving every
 * other key.
 */
export function mergeSuppressedChildConceptKey(
  metadata: SuppressionMetadata | null | undefined,
  conceptKey: string,
): SuppressionMetadata {
  const trimmed = conceptKey.trim();
  const current = readSuppressedChildConceptKeys(metadata ?? null);
  const next = Array.from(new Set([...current, trimmed].filter(Boolean))).sort();
  const base = (metadata ?? {}) as Record<string, unknown>;
  return { ...base, suppressed_child_concept_keys: next };
}

export type ParentRowForSuppression = {
  concept_key: string | null;
  metadata: SuppressionMetadata | null;
  is_routine: boolean | null;
  parent_item_id: string | null;
};

/**
 * Build a map of parent_concept_key → suppressed child concept_keys, from a
 * snapshot of planned_day_items rows. Only routine parents (parent_item_id
 * null, is_routine true) with a non-empty list contribute.
 *
 * Used by template hard-overwrite to capture suppression BEFORE wiping the
 * day, then re-apply it on the freshly inserted parents (since the hard
 * overwrite intentionally deletes the old parent rows).
 */
export function collectSuppressionMapByParentConceptKey(
  rows: ReadonlyArray<ParentRowForSuppression>,
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const r of rows) {
    if (r.parent_item_id) continue;
    if (!r.is_routine) continue;
    if (!r.concept_key) continue;
    const list = readSuppressedChildConceptKeys(r.metadata);
    if (list.length === 0) continue;
    const existing = map.get(r.concept_key) ?? [];
    map.set(
      r.concept_key,
      Array.from(new Set([...existing, ...list])).sort(),
    );
  }
  return map;
}

/** Should the given (parentConceptKey, childConceptKey) pair be suppressed? */
export function isChildConceptSuppressed(
  parentConceptKey: string | null | undefined,
  childConceptKey: string | null | undefined,
  map: Map<string, string[]>,
): boolean {
  if (!parentConceptKey || !childConceptKey) return false;
  const list = map.get(parentConceptKey);
  if (!list || list.length === 0) return false;
  return list.includes(childConceptKey);
}
