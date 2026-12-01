/**
 * Pure summary helpers for the wallet timeline rows.
 *
 * A Health-like row shows two calm numbers on the right — how many moments the
 * day holds and where its energy closed — instead of a scrolling pill rail.
 */

export type WalletRowInput = {
  eventCount: number;
  logbookCount: number;
  nutritionCount: number;
  healthCount: number;
  documentCount: number;
  plannerCount: number;
  pendingTodoCount: number;
  hasMedical: boolean;
  energySnapshot?: { endCharge: number } | null;
  planDoneCount?: number;
};

export type WalletRowSummary = {
  /** Everything the day actually holds, counted once. */
  moments: number;
  /** Closing energy in percent, or null when the day never closed one. */
  energyPct: number | null;
  /** Open corrections; rendered as a quiet marker, never a red blob. */
  pending: number;
  /** Medical involvement — icon plus text, never colour alone. */
  medical: boolean;
};

export function walletRowSummary(row: WalletRowInput): WalletRowSummary {
  const moments =
    Math.max(0, row.eventCount) +
    Math.max(0, row.logbookCount) +
    Math.max(0, row.nutritionCount) +
    Math.max(0, row.healthCount) +
    Math.max(0, row.documentCount);
  const charge = row.energySnapshot?.endCharge;
  return {
    moments,
    energyPct:
      typeof charge === "number" && Number.isFinite(charge)
        ? Math.max(0, Math.min(100, Math.round(charge)))
        : null,
    pending: Math.max(0, row.pendingTodoCount),
    medical: row.hasMedical === true,
  };
}

/**
 * The single line a future row shows: the appointment or letter it opens.
 * Falls back through the day's own summary so a row is never nameless.
 */
export function walletUpcomingTitle(row: {
  futureAppointmentTitles?: readonly string[];
  eventSummary?: string | null;
  summary?: string | null;
  documentCount?: number;
}): string | null {
  const first = row.futureAppointmentTitles?.find((title) => title.trim().length > 0);
  if (first) return first.trim();
  const fallback = (row.eventSummary ?? row.summary ?? "").trim();
  return fallback.length > 0 ? fallback : null;
}
