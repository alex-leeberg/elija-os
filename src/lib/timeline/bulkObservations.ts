/**
 * Phase 5 — Pure validation helpers for bulk-logging observations.
 *
 * Kept framework-free so they can be reused on the server (validation) and on
 * the client (disable Confirm if invalid) without dragging the Supabase admin
 * client into the bundle. Fully unit-tested.
 */
import { isFutureDay } from "./futureDayPolicy";

/** Hard cap — bulk operations larger than this are almost always a mistake. */
export const BULK_MAX_DAYS = 90;

/** Metrics that are historical only and MUST be blocked on future days. */
export const BIOMETRIC_METRIC_KEYS: ReadonlySet<string> = new Set([
  "mood",
  "sleep",
  "bowel_movement",
  "weight",
  "height",
  "head_circumference",
]);

export type BulkValidationError =
  | { kind: "empty" }
  | { kind: "too-many"; max: number; got: number }
  | { kind: "biometric-on-future"; futureDates: string[]; metricKey: string }
  | { kind: "duplicate-days" };

export function validateBulkSelection(input: {
  dates: readonly string[];
  metricKey: string;
  now?: Date;
}): BulkValidationError | null {
  const now = input.now ?? new Date();
  if (input.dates.length === 0) return { kind: "empty" };
  if (input.dates.length > BULK_MAX_DAYS) {
    return { kind: "too-many", max: BULK_MAX_DAYS, got: input.dates.length };
  }
  const seen = new Set<string>();
  for (const d of input.dates) {
    if (seen.has(d)) return { kind: "duplicate-days" };
    seen.add(d);
  }
  if (BIOMETRIC_METRIC_KEYS.has(input.metricKey)) {
    const future = input.dates.filter((d) => isFutureDay(d, now));
    if (future.length > 0) {
      return { kind: "biometric-on-future", futureDates: future, metricKey: input.metricKey };
    }
  }
  return null;
}

/** Returns the set of metric keys that should be DISABLED in the metric
 * picker, given the current selection. (Biometrics when any future day is
 * selected.) */
export function disabledMetricsForSelection(
  dates: readonly string[],
  now: Date = new Date(),
): ReadonlySet<string> {
  const hasFuture = dates.some((d) => isFutureDay(d, now));
  return hasFuture ? BIOMETRIC_METRIC_KEYS : new Set();
}

/**
 * Combine a YYYY-MM-DD day with an HH:MM local wall-clock time into a UTC
 * ISO-8601 string. The HH:MM is interpreted in the host's local timezone
 * (mirrors `combineDayWithTime` used by the single-entry HealthLoggingDrawer)
 * — so a Berlin user picking 12:00 lands at 10:00Z (CEST) or 11:00Z (CET),
 * not 12:00Z. Centralizing this fixes the timestamp drift between single
 * and bulk entries.
 */
export function combineDayAndLocalTimeToIso(
  dayDate: string,
  hour: number,
  minute: number,
): string {
  const hh = Math.max(0, Math.min(23, hour | 0));
  const mm = Math.max(0, Math.min(59, minute | 0));
  const pad = (n: number) => String(n).padStart(2, "0");
  // No trailing "Z" — parsed as LOCAL time, then converted to UTC.
  return new Date(`${dayDate}T${pad(hh)}:${pad(mm)}:00`).toISOString();
}
