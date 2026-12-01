/**
 * clearDaySelection — who survives "clear this day", and who does not.
 *
 * Two very different intents share one button:
 *
 *   - `mode: "protect-past"` (the default everywhere): today's completed rows
 *     are part of the day's PROTOCOL and must never be rewritten, and calendar
 *     rows come from outside the app. Both survive.
 *   - `mode: "purge"`: the curation intent. "Empty" has to mean empty, or the
 *     Demo Master carries yesterday's tombstones and chat into the demo. Only
 *     calendar rows survive, because the app does not own them.
 *
 * Pure: no IO, so both intents are unit-testable without a database.
 */

export type ClearDayMode = "protect-past" | "purge";

export type ClearDayRow = {
  id: string;
  source?: string | null;
  completedAt?: string | null;
  parentItemId?: string | null;
};

export type ClearDaySelection = {
  /** Rows to soft-delete. */
  deleteIds: string[];
  /** Rows that stay. */
  sacredIds: string[];
  /**
   * Surviving rows whose parent is being deleted — they must be detached first
   * so the foreign key never points at a tombstone.
   */
  orphanIds: string[];
};

export function isSacredClearDayRow(
  row: ClearDayRow,
  dayClass: "today" | "future",
  mode: ClearDayMode = "protect-past",
): boolean {
  if ((row.source ?? null) === "calendar") return true;
  if (mode === "purge") return false;
  return dayClass === "today" && !!row.completedAt;
}

export function selectClearDayRows(
  rows: readonly ClearDayRow[],
  dayClass: "today" | "future",
  mode: ClearDayMode = "protect-past",
): ClearDaySelection {
  const sacred = new Set(
    rows.filter((r) => isSacredClearDayRow(r, dayClass, mode)).map((r) => r.id),
  );
  return {
    deleteIds: rows.filter((r) => !sacred.has(r.id)).map((r) => r.id),
    sacredIds: [...sacred],
    orphanIds: rows
      .filter(
        (r) =>
          sacred.has(r.id) && !!r.parentItemId && !sacred.has(r.parentItemId as string),
      )
      .map((r) => r.id),
  };
}
