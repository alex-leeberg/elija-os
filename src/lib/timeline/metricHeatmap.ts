/**
 * Single-metric yellow heatmap — pure helper.
 *
 * When the user filters by exactly ONE numeric metric (e.g. weight only),
 * the timeline rows shed the grayscale mood ramp and adopt a 5-step
 * yellow ramp keyed off that metric's min/max across the currently
 * loaded days. Highest value → darkest yellow, lowest → lightest.
 *
 * Returns null when not applicable so the caller can fall back to the
 * existing grayscale shading.
 */

export type HeatmapEntry = { bg: string; fgOnDark: boolean; step: number };
export type HeatmapMap = Record<string, HeatmapEntry>;

export type HeatmapInputDay = {
  dayDate: string;
  metricAverages?: Record<string, number>;
};

/**
 * 5-step oklch amber ramp. Hue ~75 (true amber, not olive-green like the
 * previous H=95). L stays in-gamut at every step for the chosen C range,
 * so the perceptual ordering is strictly monotonic (lighter → darker) and
 * the lowest step is still visibly tinted instead of near-white.
 */
const STEPS = 5;
const RAMP_HUE = 75;

export function shadeForStep(step: number): HeatmapEntry {
  const s = Math.max(0, Math.min(STEPS - 1, Math.round(step)));
  // L: 0.96 → 0.62 (Δ 0.085/step), C: 0.07 → 0.16 (Δ 0.0225/step). All in sRGB gamut at H=75.
  const L = (0.96 - s * 0.085).toFixed(3);
  const C = (0.07 + s * 0.0225).toFixed(4);
  return {
    bg: `oklch(${L} ${C} ${RAMP_HUE})`,
    fgOnDark: s >= 3,
    step: s,
  };
}

export type BuildMetricHeatmapOptions = {
  /**
   * Optional inclusive lower-bound day (YYYY-MM-DD). Days strictly before
   * this date are excluded BEFORE min/max are computed AND from the output
   * map. Use to scope the yellow ramp to the user-visible time-range chip
   * (1w / 1m / 1q / 1y / …) so e.g. a 1Y view doesn't anchor min on a
   * birth-weight reading from years ago.
   */
  fromDayDate?: string;
};

export function buildMetricHeatmap(
  days: readonly HeatmapInputDay[],
  metricId: string,
  opts?: BuildMetricHeatmapOptions,
): HeatmapMap | null {
  if (!metricId) return null;
  const from = opts?.fromDayDate;
  const entries: Array<{ dayDate: string; v: number }> = [];
  for (const d of days) {
    if (from && d.dayDate < from) continue;
    const raw = d.metricAverages?.[metricId];
    // Defensive: coerce via parseFloat in case the wire payload ever
    // surfaces a string (e.g. JSON over-the-wire from a numeric column).
    const v = typeof raw === "number" ? raw : parseFloat(String(raw ?? ""));
    if (Number.isFinite(v)) {
      entries.push({ dayDate: d.dayDate, v });
    }
  }
  if (entries.length < 2) return null;
  let min = Infinity;
  let max = -Infinity;
  for (const e of entries) {
    if (e.v < min) min = e.v;
    if (e.v > max) max = e.v;
  }
  if (min === max) return null;
  const span = max - min;
  const out: HeatmapMap = {};
  for (const e of entries) {
    const ratio = (e.v - min) / span;
    const step = Math.min(STEPS - 1, Math.floor(ratio * STEPS));
    out[e.dayDate] = shadeForStep(step);
  }
  return out;
}
