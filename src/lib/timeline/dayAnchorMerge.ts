/**
 * Pure helpers for the Life Timeline day-anchor merge contract.
 *
 * Codifies the rules enforced inside `listTimelineDays` so they can be
 * unit-tested without a DB:
 *
 *   1. A `health_observations_daily` row with a real `avg_value` anchors a
 *      day, even when `sample_count === 0` (legacy manual entries that
 *      bypass `health_observations`). Tier-B keys (weight/height/…) also
 *      seed `metricAverages`.
 *   2. A raw `health_observations` row ALWAYS anchors a day at its
 *      Berlin-local date — independent of `day_index` / daily rollups.
 *   3. Raw wins: for slow clinical metrics (weight/height) the latest
 *      same-day raw sample overrides any rollup average.
 */

export const TIER_B_KEYS = new Set([
  "weight",
  "height",
  "heart_rate",
  "sleep_score",
]);

export const SLOW_TIER_B = new Set(["weight", "height"]);

export type DailyRollupRow = {
  day: string;
  metricKey: string;
  sampleCount: number;
  avgValue: number | null;
};

export type RawSampleRow = {
  id: string;
  berlinDay: string;
  observedAt: string;
  metricKey: string;
  valueNumeric: number;
  unit: string | null;
  source: string | null;
  originLabel: string | null;
};

export type DayAnchor = {
  dayDate: string;
  /** True iff at least one raw sample anchors this day. */
  hasRaw: boolean;
  /** Sum of raw samples across all metrics on this day. */
  healthCount: number;
  metricAverages: Record<string, number>;
  metricPresence: string[];
  metricSamples: Record<
    string,
    Array<{
      id: string;
      observedAt: string;
      valueNumeric: number;
      unit: string | null;
      source: string | null;
      originLabel: string | null;
    }>
  >;
};

function ensure(map: Map<string, DayAnchor>, day: string): DayAnchor {
  let row = map.get(day);
  if (!row) {
    row = {
      dayDate: day,
      hasRaw: false,
      healthCount: 0,
      metricAverages: {},
      metricPresence: [],
      metricSamples: {},
    };
    map.set(day, row);
  }
  return row;
}

/** Step 1: merge rollups. Includes rows with `avg_value` even when `sample_count = 0`. */
export function mergeDailyRollups(rows: readonly DailyRollupRow[]): Map<string, DayAnchor> {
  const out = new Map<string, DayAnchor>();
  for (const r of rows) {
    const hasValue = r.avgValue != null && Number.isFinite(r.avgValue);
    if (r.sampleCount <= 0 && !hasValue) continue;
    const row = ensure(out, r.day);
    if (!row.metricPresence.includes(r.metricKey)) row.metricPresence.push(r.metricKey);
    if (TIER_B_KEYS.has(r.metricKey) && hasValue) {
      row.metricAverages[r.metricKey] = r.avgValue as number;
    }
  }
  return out;
}

/** Step 2: merge raw samples. Anchors days that rollups missed; raw wins for SLOW_TIER_B. */
export function mergeRawSamples(
  base: Map<string, DayAnchor>,
  samples: readonly RawSampleRow[],
): Map<string, DayAnchor> {
  const sorted = [...samples].sort((a, b) =>
    a.observedAt < b.observedAt ? -1 : 1,
  );
  for (const s of sorted) {
    const row = ensure(base, s.berlinDay);
    row.hasRaw = true;
    const bucket = row.metricSamples[s.metricKey] ?? [];
    bucket.push({
      id: s.id,
      observedAt: s.observedAt,
      valueNumeric: s.valueNumeric,
      unit: s.unit,
      source: s.source,
      originLabel: s.originLabel,
    });
    row.metricSamples[s.metricKey] = bucket;
  }
  // Promote presence/healthCount/raw-wins averages.
  for (const row of base.values()) {
    let healthCount = 0;
    for (const samples of Object.values(row.metricSamples)) healthCount += samples.length;
    if (healthCount > 0) row.healthCount = healthCount;
    for (const key of SLOW_TIER_B) {
      const bucket = row.metricSamples[key];
      if (!bucket || bucket.length === 0) continue;
      const latest = bucket[bucket.length - 1];
      const v = Number(latest.valueNumeric);
      if (!Number.isFinite(v)) continue;
      row.metricAverages[key] = v;
      if (!row.metricPresence.includes(key)) row.metricPresence.push(key);
    }
    row.metricPresence.sort();
  }
  return base;
}

/** Convenience: full pipeline, returning anchors sorted newest-first. */
export function buildDayAnchors(
  rollups: readonly DailyRollupRow[],
  samples: readonly RawSampleRow[],
): DayAnchor[] {
  const merged = mergeRawSamples(mergeDailyRollups(rollups), samples);
  return Array.from(merged.values()).sort((a, b) =>
    a.dayDate < b.dayDate ? 1 : a.dayDate > b.dayDate ? -1 : 0,
  );
}
