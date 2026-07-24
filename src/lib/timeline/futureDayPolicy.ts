/**
 * Phase 2.5 — Future-Day Write Guard.
 *
 * Pure helpers that gate what can be written on a given day. Future days
 * (strictly after today, local time) are pre-fill only: only forward-looking
 * columns (medications, planner, documents) make sense. Biometric / mood /
 * sleep / bowel / nutrition columns are historical-only and must be hidden
 * for future dates.
 *
 * No React, no I/O — fully unit-testable.
 */

export type TimelineColumnKind =
  | "document"
  | "logbook"
  | "nutrition"
  | "health"
  | "medication"
  | "plan";

/** Columns admins are allowed to interact with on a future-dated day. */
export const FUTURE_DAY_ALLOWED_COLUMNS: ReadonlySet<TimelineColumnKind> =
  new Set(["medication", "plan", "document"]);

function todayIsoLocal(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toIso(input: Date | string): string | null {
  if (typeof input === "string") {
    return /^\d{4}-\d{2}-\d{2}$/.test(input) ? input : null;
  }
  if (!(input instanceof Date) || Number.isNaN(input.getTime())) return null;
  return todayIsoLocal(input);
}

/**
 * True iff `date` is strictly after today's local date. Today itself is
 * NOT future — admins can still log biometrics for today.
 */
export function isFutureDay(date: Date | string, now: Date = new Date()): boolean {
  const iso = toIso(date);
  if (!iso) return false;
  return iso > todayIsoLocal(now);
}

/**
 * Returns the set of column kinds that are writable for the given date.
 * For past/today: all columns. For future: only the forward-looking set.
 */
export function allowedColumnsForDate(
  date: Date | string,
  now: Date = new Date(),
): ReadonlySet<TimelineColumnKind> {
  if (isFutureDay(date, now)) return FUTURE_DAY_ALLOWED_COLUMNS;
  return new Set(["document", "logbook", "nutrition", "health", "medication", "plan"]);
}

/** Convenience: is a single column kind writable for the given date? */
export function isColumnAllowedForDate(
  kind: TimelineColumnKind,
  date: Date | string,
  now: Date = new Date(),
): boolean {
  return allowedColumnsForDate(date, now).has(kind);
}
