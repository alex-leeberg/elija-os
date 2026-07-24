/**
 * Pure helper — given a child's value at a given age (the 9 KiGGS LMS
 * percentile values are already computed), determine the **next higher
 * official percentile line** and the absolute delta the child needs to
 * close the gap.
 *
 * Used by the `PercentileDetailsDrawer` to render the motivational
 * "Dir fehlen {{delta}}{{unit}} bis zur P3-Linie. 97% der Kinder sind schwerer."
 * subtext on the child's row. The "children above" count is fully
 * deterministic from the target percentile number (`P3 → 97%, P10 → 90%`).
 *
 * Returns `null` when the child already exceeds every reference line
 * (i.e. they're above P97) — nothing motivational to say in that case.
 */
import { Z_PERCENTILES, type PercentileKey } from "./lms";

export type NextPercentileDelta = {
  /** Percentile key strictly greater than the child's value. */
  target: PercentileKey;
  /** Absolute gap (positive). */
  delta: number;
  /** Numeric percentile (e.g. 3 for P3, 50 for P50). */
  targetPct: number;
  /** Share of same-age children that are above the target (e.g. P3 → 97). */
  childrenAbovePct: number;
};

function percentileNumber(key: PercentileKey): number {
  return Number(key.slice(1));
}

export function nextOfficialPercentileDelta(
  childValue: number,
  percentiles: Partial<Record<PercentileKey, number>>,
): NextPercentileDelta | null {
  if (!Number.isFinite(childValue)) return null;
  // Iterate the 9 lines in ASCENDING value order. KiGGS Z_PERCENTILES is
  // already authored low → high (P3 .. P97), so the value series is
  // monotonically increasing for both weight and height tables.
  for (const { key } of Z_PERCENTILES) {
    const v = percentiles[key];
    if (v === undefined) continue;
    if (v > childValue) {
      const pct = percentileNumber(key);
      return {
        target: key,
        delta: v - childValue,
        targetPct: pct,
        childrenAbovePct: 100 - pct,
      };
    }
  }
  return null;
}
