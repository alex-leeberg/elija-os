/**
 * Tooltip snap helper for the Somatogram chart.
 *
 * Recharts' built-in tooltip targets the X-axis coordinate under the cursor,
 * which means most taps land on a "percentile-only" age and the tooltip
 * reports "no measurement at this age". The chart instead snaps the tooltip
 * to the child's mathematically closest actual observation, so a tap near
 * any real data point lands on that point.
 *
 * Pure helper — no React/Recharts deps so it can be unit tested.
 */

export type AgeMonthsPoint = { ageMonths: number };

/**
 * Return the ageMonths value of the child point closest to `cursorAgeMonths`,
 * within a max snap distance. Returns `null` when no point is within range or
 * the input list is empty.
 *
 * `maxSnapDistance` defaults to 1/3 of the current view span — generous on
 * mobile (so a tap between two widely-spaced points still resolves) but
 * tight enough that tapping far outside any data falls back to "no snap".
 */
export function nearestChildAgeMonths<T extends AgeMonthsPoint>(
  points: readonly T[],
  cursorAgeMonths: number,
  viewDomain: readonly [number, number],
  maxSnapDistance?: number,
): number | null {
  if (!Number.isFinite(cursorAgeMonths)) return null;
  if (points.length === 0) return null;
  const span = Math.max(0.5, viewDomain[1] - viewDomain[0]);
  const limit = maxSnapDistance ?? span / 3;

  let bestAge: number | null = null;
  let bestDist = Infinity;
  for (const p of points) {
    if (!Number.isFinite(p.ageMonths)) continue;
    const d = Math.abs(p.ageMonths - cursorAgeMonths);
    if (d < bestDist) {
      bestDist = d;
      bestAge = p.ageMonths;
    }
  }
  if (bestAge === null || bestDist > limit) return null;
  return bestAge;
}
