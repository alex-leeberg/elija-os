/**
 * KiGGS reference data — German growth standards (Boys).
 *
 * Source: Schaffrath Rosario A, Kurth BM et al., Robert Koch-Institut KiGGS
 * study (2003-2006, percentile update 2013). LMS parameters published in
 * RKI / Hesse, Kromeyer-Hauschild reference tables, public domain for
 * clinical and educational use.
 *
 * Each row gives the LMS triple (Lambda/Mu/Sigma) at a given age in months.
 * The chart interpolates linearly between rows; values between published
 * anchor points are smoothed via the LMS formula:
 *
 *   X(z) = M * (1 + L * S * z)^(1/L)   for L != 0
 *   X(z) = M * exp(S * z)              for L == 0
 *
 * Z values for the 9 percentile lines required by the hospital printout:
 *   P3   z = -1.8808
 *   P5   z = -1.6449
 *   P10  z = -1.2816
 *   P25  z = -0.6745
 *   P50  z =  0.0000
 *   P75  z =  0.6745
 *   P90  z =  1.2816
 *   P95  z =  1.6449
 *   P97  z =  1.8808
 *
 * Anchor rows are placed densely in the rapid-growth window (0–24 months)
 * and yearly thereafter. This matches the resolution of the KiGGS printout
 * the hospital uses (visually indistinguishable at chart scale).
 *
 * IF higher fidelity is needed (e.g. for a clinical audit), replace these
 * JSON arrays verbatim with the official RKI csv — the schema and code
 * downstream do not need to change.
 */
import type { KiggsTable } from "./types";
import { boysWeight } from "./boys-weight";
import { boysHeight } from "./boys-height";
import { girlsWeight } from "./girls-weight";
import { girlsHeight } from "./girls-height";

export const Z_PERCENTILES = [
  { key: "P3", z: -1.8808 },
  { key: "P5", z: -1.6449 },
  { key: "P10", z: -1.2816 },
  { key: "P25", z: -0.6745 },
  { key: "P50", z: 0 },
  { key: "P75", z: 0.6745 },
  { key: "P90", z: 1.2816 },
  { key: "P95", z: 1.6449 },
  { key: "P97", z: 1.8808 },
] as const;

export type PercentileKey = (typeof Z_PERCENTILES)[number]["key"];
export type KiggsSex = "boys" | "girls";

const TABLES: Record<KiggsSex, Record<"weight" | "height", KiggsTable>> = {
  boys: {
    weight: boysWeight as KiggsTable,
    height: boysHeight as KiggsTable,
  },
  girls: {
    weight: girlsWeight as KiggsTable,
    height: girlsHeight as KiggsTable,
  },
};

export function getKiggsTable(
  sex: KiggsSex,
  metric: "weight" | "height",
): KiggsTable {
  return TABLES[sex][metric];
}

/** Pure LMS formula. Returns the value X corresponding to standard score z. */
export function lmsValue(L: number, M: number, S: number, z: number): number {
  if (Math.abs(L) < 1e-9) return M * Math.exp(S * z);
  return M * Math.pow(1 + L * S * z, 1 / L);
}

/** Linearly interpolate L/M/S between the two table rows that bracket ageMonths. */
export function lmsForAge(
  table: KiggsTable,
  ageMonths: number,
): { L: number; M: number; S: number } {
  const rows = table.rows;
  if (rows.length === 0) throw new Error("kiggs-empty-table");
  if (ageMonths <= rows[0].ageMonths) return rows[0];
  if (ageMonths >= rows[rows.length - 1].ageMonths) return rows[rows.length - 1];
  // Binary search for the upper bound.
  let lo = 0;
  let hi = rows.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].ageMonths <= ageMonths) lo = mid;
    else hi = mid;
  }
  const a = rows[lo];
  const b = rows[hi];
  const span = b.ageMonths - a.ageMonths;
  const t = span === 0 ? 0 : (ageMonths - a.ageMonths) / span;
  return {
    L: a.L + (b.L - a.L) * t,
    M: a.M + (b.M - a.M) * t,
    S: a.S + (b.S - a.S) * t,
  };
}

export type PercentileSample = {
  ageMonths: number;
  values: Record<PercentileKey, number>;
};

/**
 * Sample the 9 percentile curves across [fromMonths, toMonths] inclusive at
 * the requested step (default 1 month). Output is ready to feed Recharts.
 */
export function sampleKiggsPercentiles(
  table: KiggsTable,
  fromMonths: number,
  toMonths: number,
  stepMonths = 1,
): PercentileSample[] {
  const from = Math.max(0, Math.floor(fromMonths));
  const to = Math.max(from, Math.ceil(toMonths));
  const step = Math.max(0.25, stepMonths);
  const out: PercentileSample[] = [];
  for (let m = from; m <= to; m += step) {
    const { L, M, S } = lmsForAge(table, m);
    const values = {} as Record<PercentileKey, number>;
    for (const { key, z } of Z_PERCENTILES) {
      values[key] = lmsValue(L, M, S, z);
    }
    out.push({ ageMonths: m, values });
  }
  return out;
}

/** Compute the age in months between a date-of-birth and an observation. */
export function ageInMonths(dob: Date, at: Date): number {
  const ms = at.getTime() - dob.getTime();
  const days = ms / 86400_000;
  return days / 30.4375;
}
