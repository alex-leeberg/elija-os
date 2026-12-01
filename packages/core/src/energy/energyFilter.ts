/**
 * energyFilter.ts — "show me only the draining activities".
 *
 * The activity library is long; energy is the one axis a parent plans by. The
 * filter reads the fine-grained ledger delta first and falls back to the coarse
 * charge/drain/neutral flag, so rows that predate the ledger still classify.
 */

export type EnergyFilterKey = "all" | "charge" | "drain" | "neutral";

export const ENERGY_FILTERS: EnergyFilterKey[] = ["all", "charge", "drain", "neutral"];

export type EnergyFilterRow = {
  energyImpact?: "charge" | "drain" | "neutral" | null;
  energyDelta?: number | null;
};

/** Coarse bucket for a row, or null when the row carries no energy signal. */
export function energyBucket(row: EnergyFilterRow): "charge" | "drain" | "neutral" | null {
  if (typeof row.energyDelta === "number" && row.energyDelta !== 0) {
    return row.energyDelta > 0 ? "charge" : "drain";
  }
  if (row.energyImpact) return row.energyImpact;
  if (row.energyDelta === 0) return "neutral";
  return null;
}

export function matchesEnergyFilter(row: EnergyFilterRow, filter: EnergyFilterKey): boolean {
  if (filter === "all") return true;
  return energyBucket(row) === filter;
}
