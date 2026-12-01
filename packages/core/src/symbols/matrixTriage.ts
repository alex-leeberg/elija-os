/**
 * matrixTriage.ts — triage helpers for a 60-row symbol matrix.
 *
 * With ~60 activities per set, "what is blocking my share?" must be one tap
 * away. Two things withhold artwork from the community store: a personal-photo
 * declaration, and an activity that is not part of the canonical vocabulary.
 * These pure helpers turn that into filters, counters, and grouped reasons so
 * the UI stays presentation-only.
 */

export type MatrixFilterKey =
  | "all"
  | "missing"
  | "photo"
  | "custom"
  | "standard"
  | "steps"
  | "lowres";

/** Chips every family admin sees, in the same order as the activity library. */
export const MATRIX_FILTERS: MatrixFilterKey[] = [
  "all",
  "missing",
  "standard",
  "custom",
  "photo",
  "steps",
];

/** Founder-only extra: artwork still below the current pixel budget. */
export const FOUNDER_MATRIX_FILTERS: MatrixFilterKey[] = [...MATRIX_FILTERS, "lowres"];

export function matrixFiltersFor(isFounder: boolean): MatrixFilterKey[] {
  return isFounder ? FOUNDER_MATRIX_FILTERS : MATRIX_FILTERS;
}

export type TriageRow = {
  isCanonical?: boolean;
  tags?: readonly string[];
  parentConceptId?: string | null;
  asset?: {
    contentType?: "ai_based" | "personal_photo";
    resolution?: { state: "ok" | "legacy" | "unknown" } | null;
  } | null;
};

/** Artwork that should be re-shot: below budget, or with no recorded size. */
export function isLowResRow(row: TriageRow): boolean {
  const state = row.asset?.resolution?.state;
  return state === "legacy" || state === "unknown";
}

export function matchesMatrixFilter(row: TriageRow, filter: MatrixFilterKey): boolean {
  switch (filter) {
    case "missing":
      return !row.asset;
    case "photo":
      return row.asset?.contentType === "personal_photo";
    case "custom":
      // Rows on a family-only activity: never shareable, so worth isolating.
      return row.isCanonical === false;
    case "standard":
      return row.isCanonical !== false;
    case "steps":
      return Boolean(row.parentConceptId);
    case "lowres":
      return Boolean(row.asset) && isLowResRow(row);
    case "all":
    default:
      return true;
  }
}

/** Category chips are built from the activity tags actually in use. */
export function collectMatrixCategories(
  rows: readonly TriageRow[],
): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const tag of row.tags ?? []) {
      const clean = tag.trim();
      if (!clean) continue;
      counts.set(clean, (counts.get(clean) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export function matchesMatrixCategory(row: TriageRow, category: string | null): boolean {
  if (!category) return true;
  return (row.tags ?? []).some((tag) => tag.trim() === category);
}

export type MatrixSummary = {
  total: number;
  mapped: number;
  photos: number;
  nonCanonical: number;
  canonical: number;
  steps: number;
  /** Images below the pixel budget or without recorded dimensions. */
  lowRes: number;
  /** Rows with an image that is neither a photo nor a custom activity. */
  shareable: number;
};

export function summarizeMatrix(rows: readonly TriageRow[]): MatrixSummary {
  let mapped = 0;
  let photos = 0;
  let nonCanonical = 0;
  let shareable = 0;
  let steps = 0;
  let lowRes = 0;

  for (const row of rows) {
    const isCanonical = row.isCanonical !== false;
    if (!isCanonical) nonCanonical += 1;
    if (row.parentConceptId) steps += 1;
    if (!row.asset) continue;
    mapped += 1;
    if (isLowResRow(row)) lowRes += 1;
    if (row.asset.contentType === "personal_photo") {
      photos += 1;
      continue;
    }
    if (isCanonical) shareable += 1;
  }

  return {
    total: rows.length,
    mapped,
    photos,
    nonCanonical,
    canonical: rows.length - nonCanonical,
    steps,
    lowRes,
    shareable,
  };
}


export type WithheldReason = "not-canonical" | "personal-photo" | "retired";

export type WithheldGroup<T> = {
  reason: WithheldReason;
  /** Matrix filter that isolates this cause. */
  filter: MatrixFilterKey;
  items: T[];
};

/**
 * Group withheld assets by cause so the sharing card can offer one jump per
 * cause instead of a flat, unactionable list of concept keys.
 */
export function groupWithheldReasons<T extends { reason: WithheldReason }>(
  withheld: readonly T[],
): Array<WithheldGroup<T>> {
  const order: WithheldReason[] = ["personal-photo", "not-canonical", "retired"];
  const filterFor: Record<WithheldReason, MatrixFilterKey> = {
    "personal-photo": "photo",
    "not-canonical": "custom",
    // A withdrawn standard is, from the matrix's point of view, a custom
    // activity again — the same filter isolates it.
    retired: "custom",
  };

  const groups: Array<WithheldGroup<T>> = [];
  for (const reason of order) {
    const items = withheld.filter((item) => item.reason === reason);
    if (items.length === 0) continue;
    groups.push({ reason, filter: filterFor[reason], items });
  }
  return groups;
}
