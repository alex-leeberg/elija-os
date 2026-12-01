/**
 * logChip — the day's own notes, filed at the card they belong to.
 *
 * The child's sentences already hang at the activity they were said during
 * (`kid/messageAttach.ts`). Everything else the day records — what was eaten,
 * what the scale said, which medicine was given, how the night went — follows
 * exactly the same rule, so there is only ONE protocol and no second input
 * system.
 *
 * Difference to a sentence: a log entry can legitimately belong to NO activity
 * (added later, or on a day where nothing was ticked off). Those entries are
 * not dropped and not forced under a random card — they are returned as
 * `unanchored` and rendered in the day boxes below the plan.
 *
 * Pure + React-free; tested in logChip.test.ts.
 */

export type DayLogKind =
  | "food"
  | "weight"
  | "medication"
  | "sleep"
  | "bowel"
  | "note"
  | "document"
  | "health";

/** Which table the row lives in — the parent's delete needs to know. */
export type DayLogSource =
  | "nutrition_log_entries"
  | "daily_metric_entries"
  | "health_observations"
  | "daily_logbook_entries"
  | "documents_registry";

export type DayLogChip = {
  id: string;
  kind: DayLogKind;
  source: DayLogSource;
  /** Short human label: "Pizza", "Gewicht", "Ibuprofen". */
  label: string;
  /** Optional measured value, already formatted: "18,4 kg". */
  value?: string | null;
  /** Raw numeric value and unit, used by the correction drawer. */
  valueNumeric?: number | null;
  unit?: string | null;
  /** Nutrition tag key whose family default unit may be remembered. */
  tagKey?: string | null;
  /** Food chips only: the nutrition tag is a drink (category "Getränk"). */
  isDrink?: boolean;
  /** Food chips only: optional serving sizes stored on the food. */
  gramsPerPack?: number | null;
  mlPerServing?: number | null;
  /** Round picture (food photo, medicine photo); icon is the fallback. */
  imageUrl?: string | null;
  /** ISO instant the entry was recorded. */
  createdAt: string;
  /** The activity this entry belongs to, when it has one. */
  plannedDayItemId?: string | null;
  /** True when the child logged it themselves through the talker. */
  fromChild?: boolean;
  /** Machine-readable provenance for health rows; absent for non-health sources. */
  origin?: string | null;
};

export type DayLogSummary = {
  key: string;
  label: string;
  count: number;
  imageUrl: string | null;
  chips: DayLogChip[];
};

/** `parentItemId`: routine step — its entries show at the routine card (steps are not top-level rows). */
export type DayLogRow = { id: string; parentItemId?: string | null };

export type AttachedDayLog = {
  /** Chips rendered directly below their card. */
  byRow: Map<string, DayLogChip[]>;
  /** Chips that belong to the day, not to a card — they go into the day boxes. */
  unanchored: DayLogChip[];
};

function sortByTime(list: DayLogChip[]): DayLogChip[] {
  return list.slice().sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

/** Walks a routine step up to its top-level card (cycle-safe). */
export function topAnchor(id: string | null | undefined, parentOf: ReadonlyMap<string, string>): string | null {
  let current = id ?? null;
  const seen = new Set<string>();
  while (current && parentOf.has(current) && !seen.has(current)) {
    seen.add(current);
    current = parentOf.get(current)!;
  }
  return current;
}

export function attachDayLogChips(
  rows: readonly DayLogRow[],
  chips: readonly DayLogChip[],
): AttachedDayLog {
  const parentOf = new Map<string, string>();
  for (const row of rows) if (row.parentItemId) parentOf.set(row.id, row.parentItemId);
  const rowIds = new Set(rows.filter((row) => !row.parentItemId).map((row) => row.id));
  const byRow = new Map<string, DayLogChip[]>();
  const unanchored: DayLogChip[] = [];

  for (const chip of chips) {
    const anchor = topAnchor(chip.plannedDayItemId, parentOf);
    if (anchor && rowIds.has(anchor)) {
      const list = byRow.get(anchor) ?? [];
      list.push(chip);
      byRow.set(anchor, list);
      continue;
    }
    // Anchored at a card that is not on screen (deleted, other day) counts as
    // "belongs to the day" — never invent a different card for it.
    unanchored.push(chip);
  }

  for (const [rowId, list] of byRow) byRow.set(rowId, sortByTime(list));
  return { byRow, unanchored: sortByTime(unanchored) };
}

/** Every food chip of the day, no matter which card it hangs at. */
export function dayLogChipsOfKind(
  chips: readonly DayLogChip[],
  kinds: readonly DayLogKind[],
): DayLogChip[] {
  const wanted = new Set(kinds);
  return sortByTime(chips.filter((chip) => wanted.has(chip.kind)));
}

/** Kinds that belong in the "Ernährung heute" box. */
export const NUTRITION_LOG_KINDS: DayLogKind[] = ["food"];
/** Kinds that belong in the "Gesundheit heute" box. */
export const HEALTH_LOG_KINDS: DayLogKind[] = [
  "weight",
  "medication",
  "bowel",
  "sleep",
  "health",
  "document",
  "note",
];

/** Imported vitals belong in the energy/vitals drawer, not the family log box. */
export function belongsInHealthLogBox(chip: DayLogChip): boolean {
  if (!HEALTH_LOG_KINDS.includes(chip.kind)) return false;
  return chip.source !== "health_observations" || chip.origin === "manual";
}

/** Repeated food/medicine entries become one honest count without losing rows. */
export function summarizeDayLogChips(chips: readonly DayLogChip[]): DayLogSummary[] {
  const groups = new Map<string, DayLogChip[]>();
  for (const chip of chips) {
    const key = `${chip.kind}:${chip.label.trim().toLocaleLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), chip]);
  }
  return [...groups.entries()]
    .map(([key, rows]) => {
      const sorted = sortByTime(rows);
      const latest = sorted[sorted.length - 1] ?? rows[0];
      return {
        key,
        label: latest?.label ?? "",
        count: sorted.length,
        imageUrl: latest?.imageUrl ?? null,
        chips: sorted,
      };
    })
    .filter((group) => group.count > 1)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/* ------------------------------------------------------------------ */
/* Grouping — the log is a footnote, never a wall                      */
/* ------------------------------------------------------------------ */

/**
 * The day's notes always live on ONE line that scrolls sideways, so a busy
 * lunch can never push the plan apart. Only a real burst gets a "show more",
 * exactly like the child's sentences.
 */
export const DAY_LOG_OPEN_LIMIT = 2;
/** More than this and the row offers to open up into a full stack. */
export const DAY_LOG_RAIL_LIMIT = 4;

export type DayLogGroup = {
  layout: "stack" | "rail";
  chips: DayLogChip[];
  collapsible: boolean;
};

export function groupDayLogChips(
  chips: readonly DayLogChip[],
  options: { expanded?: boolean } = {},
): DayLogGroup {
  const list = chips.slice();
  const collapsible = list.length > DAY_LOG_RAIL_LIMIT;
  if (collapsible && options.expanded) {
    return { layout: "stack", chips: list, collapsible: true };
  }
  return { layout: "rail", chips: list, collapsible };
}


/** Counts for the calm "Heute protokolliert" button: same filters as the day boxes. */
export function summarizeDayLogCounts(chips: readonly DayLogChip[]): { food: number; health: number } {
  return {
    food: chips.filter((chip) => NUTRITION_LOG_KINDS.includes(chip.kind)).length,
    health: chips.filter((chip) => HEALTH_LOG_KINDS.includes(chip.kind) && belongsInHealthLogBox(chip)).length,
  };
}
