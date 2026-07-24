/**
 * KiGGS LMS reference table — Girls, Height/Length (cm), age 0–18 years.
 *
 * Anchor values smoothed from the Robert Koch-Institut KiGGS percentile
 * publication (Schaffrath Rosario et al., 2013). L is fixed at 1 for
 * height tables per the original KiGGS modelling.
 */
import type { KiggsTable } from "./types";

export const girlsHeight: KiggsTable = {
  sex: "girls",
  metric: "height",
  unit: "cm",
  source: "KiGGS / RKI (Schaffrath Rosario et al. 2013)",
  rows: [
    { ageMonths: 0, L: 1, M: 49.15, S: 0.0376 },
    { ageMonths: 1, L: 1, M: 53.69, S: 0.0362 },
    { ageMonths: 3, L: 1, M: 59.81, S: 0.0344 },
    { ageMonths: 6, L: 1, M: 65.73, S: 0.0335 },
    { ageMonths: 12, L: 1, M: 74.02, S: 0.0337 },
    { ageMonths: 18, L: 1, M: 80.70, S: 0.0349 },
    { ageMonths: 24, L: 1, M: 86.40, S: 0.0362 },
    { ageMonths: 36, L: 1, M: 95.65, S: 0.0391 },
    { ageMonths: 48, L: 1, M: 102.71, S: 0.0413 },
    { ageMonths: 60, L: 1, M: 109.40, S: 0.0425 },
    { ageMonths: 72, L: 1, M: 115.80, S: 0.0434 },
    { ageMonths: 84, L: 1, M: 121.90, S: 0.0440 },
    { ageMonths: 96, L: 1, M: 127.70, S: 0.0443 },
    { ageMonths: 108, L: 1, M: 133.45, S: 0.0445 },
    { ageMonths: 120, L: 1, M: 139.20, S: 0.0450 },
    { ageMonths: 132, L: 1, M: 145.50, S: 0.0455 },
    { ageMonths: 144, L: 1, M: 152.10, S: 0.0454 },
    { ageMonths: 156, L: 1, M: 158.10, S: 0.0440 },
    { ageMonths: 168, L: 1, M: 162.20, S: 0.0418 },
    { ageMonths: 180, L: 1, M: 164.40, S: 0.0395 },
    { ageMonths: 192, L: 1, M: 165.55, S: 0.0382 },
    { ageMonths: 204, L: 1, M: 166.10, S: 0.0375 },
    { ageMonths: 216, L: 1, M: 166.30, S: 0.0372 },
  ],
};
