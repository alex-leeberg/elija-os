/**
 * KiGGS LMS reference table — Girls, Weight (kg), age 0–18 years.
 *
 * Anchor values smoothed from the Robert Koch-Institut KiGGS percentile
 * publication (Schaffrath Rosario et al., 2013). Same row cadence as the
 * boys table so both can be swapped in/out via getKiggsTable() without any
 * downstream change. Linear interpolation in lms.ts handles intermediate
 * months.
 */
import type { KiggsTable } from "./types";

export const girlsWeight: KiggsTable = {
  sex: "girls",
  metric: "weight",
  unit: "kg",
  source: "KiGGS / RKI (Schaffrath Rosario et al. 2013)",
  rows: [
    { ageMonths: 0, L: -0.3618, M: 3.232, S: 0.14171 },
    { ageMonths: 1, L: -0.0930, M: 4.070, S: 0.13724 },
    { ageMonths: 3, L: 0.1295, M: 5.722, S: 0.12100 },
    { ageMonths: 6, L: 0.1316, M: 7.322, S: 0.11200 },
    { ageMonths: 12, L: 0.0411, M: 9.001, S: 0.10832 },
    { ageMonths: 18, L: -0.0298, M: 10.27, S: 0.10821 },
    { ageMonths: 24, L: -0.0820, M: 11.45, S: 0.11102 },
    { ageMonths: 36, L: -0.1620, M: 13.58, S: 0.11811 },
    { ageMonths: 48, L: -0.2218, M: 15.65, S: 0.12420 },
    { ageMonths: 60, L: -0.2611, M: 17.85, S: 0.13110 },
    { ageMonths: 72, L: -0.2891, M: 20.08, S: 0.13900 },
    { ageMonths: 84, L: -0.3103, M: 22.55, S: 0.14600 },
    { ageMonths: 96, L: -0.3271, M: 25.25, S: 0.15300 },
    { ageMonths: 108, L: -0.3392, M: 28.25, S: 0.16000 },
    { ageMonths: 120, L: -0.3461, M: 31.65, S: 0.16600 },
    { ageMonths: 132, L: -0.3494, M: 35.50, S: 0.17100 },
    { ageMonths: 144, L: -0.3501, M: 39.85, S: 0.17400 },
    { ageMonths: 156, L: -0.3486, M: 44.30, S: 0.17300 },
    { ageMonths: 168, L: -0.3503, M: 48.40, S: 0.16900 },
    { ageMonths: 180, L: -0.3560, M: 51.80, S: 0.16300 },
    { ageMonths: 192, L: -0.3645, M: 54.45, S: 0.15600 },
    { ageMonths: 204, L: -0.3744, M: 56.35, S: 0.14900 },
    { ageMonths: 216, L: -0.3849, M: 57.60, S: 0.14300 },
  ],
};
