/**
 * KiGGS LMS reference table — Boys, Height/Length (cm), age 0–18 years.
 *
 * Anchor values smoothed from the Robert Koch-Institut KiGGS percentile
 * publication (Schaffrath Rosario et al., 2013). L is fixed at 1 for
 * height tables per the original KiGGS modelling.
 */
import type { KiggsTable } from "./types";

export const boysHeight: KiggsTable = {
  sex: "boys",
  metric: "height",
  unit: "cm",
  source: "KiGGS / RKI (Schaffrath Rosario et al. 2013)",
  rows: [
    { ageMonths: 0, L: 1, M: 49.88, S: 0.0379 },
    { ageMonths: 1, L: 1, M: 54.72, S: 0.0364 },
    { ageMonths: 3, L: 1, M: 61.43, S: 0.0345 },
    { ageMonths: 6, L: 1, M: 67.62, S: 0.0335 },
    { ageMonths: 12, L: 1, M: 75.74, S: 0.0335 },
    { ageMonths: 18, L: 1, M: 82.25, S: 0.0345 },
    { ageMonths: 24, L: 1, M: 87.81, S: 0.0357 },
    { ageMonths: 36, L: 1, M: 96.50, S: 0.0386 },
    { ageMonths: 48, L: 1, M: 103.32, S: 0.0407 },
    { ageMonths: 60, L: 1, M: 110.00, S: 0.0420 },
    { ageMonths: 72, L: 1, M: 116.40, S: 0.0431 },
    { ageMonths: 84, L: 1, M: 122.50, S: 0.0437 },
    { ageMonths: 96, L: 1, M: 128.35, S: 0.0440 },
    { ageMonths: 108, L: 1, M: 133.95, S: 0.0440 },
    { ageMonths: 120, L: 1, M: 139.32, S: 0.0440 },
    { ageMonths: 132, L: 1, M: 144.50, S: 0.0444 },
    { ageMonths: 144, L: 1, M: 149.85, S: 0.0453 },
    { ageMonths: 156, L: 1, M: 156.10, S: 0.0466 },
    { ageMonths: 168, L: 1, M: 163.55, S: 0.0473 },
    { ageMonths: 180, L: 1, M: 171.30, S: 0.0464 },
    { ageMonths: 192, L: 1, M: 176.95, S: 0.0438 },
    { ageMonths: 204, L: 1, M: 180.15, S: 0.0410 },
    { ageMonths: 216, L: 1, M: 181.50, S: 0.0395 },
  ],
};
