/**
 * Phase 2.3 — Backfill time-gate.
 *
 * When a clinical document's date is older than the configured threshold
 * (in months), we enter "Backfill Mode": health observations are still
 * saved (so the timeline + somatogram show the historical data), but we
 * suppress generating tasks, appointments, or planner inserts derived
 * from the same document — those would be stale and noisy.
 *
 * Pure function so it's easy to unit-test without DB/LLM mocks.
 */

export type BackfillGateInput = {
  /** YYYY-MM-DD or full ISO. May be null when extraction failed to find a date. */
  documentDate: string | null;
  /** Reference "now" — defaults to current time. Injectable for tests. */
  now?: Date;
  /** Threshold in months (default 6). */
  thresholdMonths?: number;
};

export type BackfillGateResult = {
  /** True when the document is older than the threshold. */
  isBackfill: boolean;
  /** Whole-month age of the document. `null` when the doc date is unknown. */
  ageMonths: number | null;
  /** True when downstream task/appointment/planner generation should run. */
  allowFutureItems: boolean;
};

export const DEFAULT_BACKFILL_THRESHOLD_MONTHS = 6;

function parseDateOnly(input: string): Date | null {
  const trimmed = input.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const d = new Date(`${trimmed}T00:00:00.000Z`);
  return Number.isFinite(d.getTime()) ? d : null;
}

/** Whole-month difference between `from` and `to` (to >= from → positive). */
export function monthsBetween(from: Date, to: Date): number {
  const yearDelta = to.getUTCFullYear() - from.getUTCFullYear();
  const monthDelta = to.getUTCMonth() - from.getUTCMonth();
  let months = yearDelta * 12 + monthDelta;
  if (to.getUTCDate() < from.getUTCDate()) months -= 1;
  return months;
}

export function evaluateBackfillGate(
  input: BackfillGateInput,
): BackfillGateResult {
  const threshold = Math.max(
    0,
    Math.floor(input.thresholdMonths ?? DEFAULT_BACKFILL_THRESHOLD_MONTHS),
  );
  const now = input.now ?? new Date();

  if (!input.documentDate) {
    // No clinical date → treat as current (allow future items).
    return { isBackfill: false, ageMonths: null, allowFutureItems: true };
  }
  const d = parseDateOnly(input.documentDate);
  if (!d) {
    return { isBackfill: false, ageMonths: null, allowFutureItems: true };
  }
  if (d.getTime() > now.getTime()) {
    // Future-dated document → always allow.
    return { isBackfill: false, ageMonths: 0, allowFutureItems: true };
  }
  const ageMonths = monthsBetween(d, now);
  const isBackfill = ageMonths > threshold;
  return { isBackfill, ageMonths, allowFutureItems: !isBackfill };
}
