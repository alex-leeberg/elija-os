/**
 * Pure helper for the Somatogram chart row + Y-domain computation.
 *
 * Decouples the DATA domain (always full so the child's trend line continues
 * off-screen on zoom) from the VIEW domain (drives X-axis + Y-axis bounds).
 *
 * Recharts clips overflowing X values when the XAxis has `allowDataOverflow`,
 * so passing all child points lets the `<Line dataKey="child">` draw seamless
 * segments that connect to neighbours just past the visible edge.
 */
import {
  Z_PERCENTILES,
  lmsForAge,
  lmsValue,
  sampleKiggsPercentiles,
  type PercentileKey,
} from "@/lib/medical/kiggs/lms";
import type { getKiggsTable } from "@/lib/medical/kiggs/lms";

export type ChildPoint = {
  ageMonths: number;
  value: number;
  p3: number;
  source: string | null;
  originLabel: string | null;
  /** Drives the clickable source button in the percentile detail drawer. */
  sourceDocumentId?: string | null;
  /** ISO timestamp — used to render the calendar date next to the age. */
  observedAt?: string | null;
};

export type SomatogramRow = {
  ageMonths: number;
  ageYears: number;
} & Partial<Record<PercentileKey, number>> & {
    child?: number;
    childRed?: number;
    childSource?: string | null;
    childOriginLabel?: string | null;
    childSourceDocumentId?: string | null;
    childObservedAt?: string | null;
  };

const PERC_KEYS: PercentileKey[] = Z_PERCENTILES.map((p) => p.key);

export type BuildRowsInput = {
  table: ReturnType<typeof getKiggsTable>;
  /** Outer chart bounds — used to bound the cheap percentile sampling. */
  fullDomain: [number, number];
  /** Currently visible window — drives sampling density + Y bounds. */
  viewDomain: [number, number];
  /** All child measurements, NOT pre-filtered. */
  childPoints: ChildPoint[];
};

export type BuildRowsResult = {
  rows: SomatogramRow[];
  yDomain: [number, number];
};

/**
 * Build the merged percentile-band + child-point row array AND the Y-axis
 * domain that fits the currently visible data only.
 *
 * Rules:
 * - KiGGS percentile samples cover `viewDomain` at a step adapted to its
 *   span (denser when zoomed in, so the curves stay smooth).
 * - Child points are ALL included, even those outside `viewDomain`, so the
 *   child line draws continuously across the visible edges.
 * - Y-domain considers percentile bands inside `viewDomain` AND only the
 *   child points whose age falls inside `viewDomain`. Off-screen child
 *   readings never squash the Y axis.
 */
export function buildSomatogramRows(input: BuildRowsInput): BuildRowsResult {
  const { table, viewDomain, childPoints } = input;
  const [lo, hi] = viewDomain;
  const span = hi - lo;
  const step = span <= 24 ? 0.5 : span <= 72 ? 1 : 2;

  const samples = sampleKiggsPercentiles(table, lo, hi, step);
  const byKey = new Map<number, SomatogramRow>();
  for (const s of samples) {
    const r: SomatogramRow = {
      ageMonths: s.ageMonths,
      ageYears: s.ageMonths / 12,
    };
    for (const k of PERC_KEYS) r[k] = s.values[k];
    byKey.set(Math.round(s.ageMonths * 100), r);
  }

  // Inject EVERY child point — including those outside the view — so the
  // child line connects across the zoom edges. Out-of-view rows still get
  // the full KiGGS percentile snapshot at their exact age, so clicking
  // them still opens a meaningful details drawer.
  for (const p of childPoints) {
    const k = Math.round(p.ageMonths * 100);
    const below = p.value < p.p3;
    const payload = below
      ? {
          child: p.value,
          childRed: p.value,
          childSource: p.source,
          childOriginLabel: p.originLabel,
          childSourceDocumentId: p.sourceDocumentId ?? null,
          childObservedAt: p.observedAt ?? null,
        }
      : {
          child: p.value,
          childSource: p.source,
          childOriginLabel: p.originLabel,
          childSourceDocumentId: p.sourceDocumentId ?? null,
          childObservedAt: p.observedAt ?? null,
        };
    const existing = byKey.get(k);
    if (existing) {
      Object.assign(existing, payload);
    } else {
      const { L, M, S } = lmsForAge(table, p.ageMonths);
      const percentiles: Partial<Record<PercentileKey, number>> = {};
      for (const { key, z } of Z_PERCENTILES) {
        percentiles[key] = lmsValue(L, M, S, z);
      }
      byKey.set(k, {
        ageMonths: p.ageMonths,
        ageYears: p.ageMonths / 12,
        ...percentiles,
        ...payload,
      });
    }
  }

  const rows = [...byKey.values()].sort((a, b) => a.ageMonths - b.ageMonths);

  // Y-domain: visible-only. Off-screen child readings MUST NOT squash the axis.
  let yLo = Infinity;
  let yHi = -Infinity;
  for (const r of rows) {
    if (r.ageMonths < lo || r.ageMonths > hi) continue;
    if (typeof r.P3 === "number") yLo = Math.min(yLo, r.P3);
    if (typeof r.P97 === "number") yHi = Math.max(yHi, r.P97);
    if (typeof r.child === "number") {
      yLo = Math.min(yLo, r.child);
      yHi = Math.max(yHi, r.child);
    }
  }
  let yDomain: [number, number];
  if (!Number.isFinite(yLo) || !Number.isFinite(yHi)) {
    yDomain = table.unit === "kg" ? [0, 80] : [40, 200];
  } else {
    const pad = (yHi - yLo) * 0.06 || 1;
    yDomain = [Math.max(0, yLo - pad), yHi + pad];
  }

  return { rows, yDomain };
}
