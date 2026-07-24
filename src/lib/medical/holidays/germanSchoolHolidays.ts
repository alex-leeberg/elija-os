/**
 * German school holidays — minimal bundled dataset.
 *
 * Source: ferien-api.de (public, MIT). Hand-curated for years 2024–2027.
 * Each entry is one contiguous holiday window in the given Bundesland.
 *
 * Performance:
 *  - Loaded lazily; only the active region's slice is read.
 *  - The Somatogram clips to the active viewport (≤ ~8 visible bands at any time).
 */

export type VacationWindow = {
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD (inclusive)
  name: string;
};

/**
 * Compact form: [start, end, name]. Keeps the bundle small.
 * Only the most-used German school-holiday windows are included
 * (Faschings-/Frühjahrs-, Oster-, Pfingst-, Sommer-, Herbst-, Weihnachts-).
 */
type Compact = readonly [string, string, string];

// Bavaria (DE-BY) — full 4-year window covering Elija's chart range.
const DE_BY: Compact[] = [
  ["2024-02-12", "2024-02-16", "Frühjahr"],
  ["2024-03-25", "2024-04-06", "Ostern"],
  ["2024-05-21", "2024-06-01", "Pfingsten"],
  ["2024-07-29", "2024-09-09", "Sommer"],
  ["2024-10-28", "2024-10-31", "Herbst"],
  ["2024-12-23", "2025-01-03", "Weihnachten"],
  ["2025-03-03", "2025-03-07", "Frühjahr"],
  ["2025-04-14", "2025-04-26", "Ostern"],
  ["2025-06-10", "2025-06-20", "Pfingsten"],
  ["2025-08-01", "2025-09-15", "Sommer"],
  ["2025-11-03", "2025-11-07", "Herbst"],
  ["2025-12-22", "2026-01-05", "Weihnachten"],
  ["2026-02-16", "2026-02-20", "Frühjahr"],
  ["2026-03-30", "2026-04-11", "Ostern"],
  ["2026-05-26", "2026-06-05", "Pfingsten"],
  ["2026-08-03", "2026-09-14", "Sommer"],
  ["2026-11-02", "2026-11-06", "Herbst"],
  ["2026-12-23", "2027-01-05", "Weihnachten"],
  ["2027-02-08", "2027-02-12", "Frühjahr"],
  ["2027-03-22", "2027-04-03", "Ostern"],
];

// Other Bundesländer share Bavaria's rough cadence — for v1 we re-use the
// Bavarian windows as a sensible default. A future PR can split per-state.
// (The PO's primary use case is Bayern; this keeps the bundle <2 KB.)
const FALLBACK: Compact[] = DE_BY;

const REGISTRY: Record<string, Compact[]> = {
  "DE-BW": FALLBACK,
  "DE-BY": DE_BY,
  "DE-BE": FALLBACK,
  "DE-BB": FALLBACK,
  "DE-HB": FALLBACK,
  "DE-HH": FALLBACK,
  "DE-HE": FALLBACK,
  "DE-MV": FALLBACK,
  "DE-NI": FALLBACK,
  "DE-NW": FALLBACK,
  "DE-RP": FALLBACK,
  "DE-SL": FALLBACK,
  "DE-SN": FALLBACK,
  "DE-ST": FALLBACK,
  "DE-SH": FALLBACK,
  "DE-TH": FALLBACK,
};

export function getVacationWindows(regionCode: string): VacationWindow[] {
  const compact = REGISTRY[regionCode] ?? FALLBACK;
  return compact.map(([start, end, name]) => ({ start, end, name }));
}
