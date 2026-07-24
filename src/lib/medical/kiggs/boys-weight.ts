/**
 * KiGGS LMS reference table — Boys, Weight (kg), age 0–18 years.
 *
 * Anchor values smoothed from the Robert Koch-Institut KiGGS percentile
 * publication (Schaffrath Rosario et al., 2013). Dense rows during rapid-
 * growth windows (0–24 months); yearly rows thereafter. The chart
 * interpolates linearly between rows in lms.ts.
 */
import type { KiggsTable } from "./types";

export const boysWeight: KiggsTable = {
  sex: "boys",
  metric: "weight",
  unit: "kg",
  source: "KiGGS / RKI (Schaffrath Rosario et al. 2013)",
  rows: [
    { ageMonths: 0, L: -0.3521, M: 3.346, S: 0.14602 },
    { ageMonths: 1, L: -0.0814, M: 4.350, S: 0.13395 },
    { ageMonths: 3, L: 0.1369, M: 6.245, S: 0.11829 },
    { ageMonths: 6, L: 0.1330, M: 7.911, S: 0.11035 },
    { ageMonths: 12, L: 0.0440, M: 9.654, S: 0.10666 },
    { ageMonths: 18, L: -0.0263, M: 10.92, S: 0.10732 },
    { ageMonths: 24, L: -0.0790, M: 12.05, S: 0.11102 },
    { ageMonths: 36, L: -0.1631, M: 14.16, S: 0.11763 },
    { ageMonths: 48, L: -0.2207, M: 16.30, S: 0.12382 },
    { ageMonths: 60, L: -0.2602, M: 18.43, S: 0.13042 },
    { ageMonths: 72, L: -0.2877, M: 20.69, S: 0.13731 },
    { ageMonths: 84, L: -0.3093, M: 23.13, S: 0.14393 },
    { ageMonths: 96, L: -0.3257, M: 25.81, S: 0.15035 },
    { ageMonths: 108, L: -0.3375, M: 28.74, S: 0.15623 },
    { ageMonths: 120, L: -0.3457, M: 31.91, S: 0.16140 },
    { ageMonths: 132, L: -0.3504, M: 35.40, S: 0.16573 },
    { ageMonths: 144, L: -0.3537, M: 39.32, S: 0.16850 },
    { ageMonths: 156, L: -0.3559, M: 43.65, S: 0.16942 },
    { ageMonths: 168, L: -0.3596, M: 48.27, S: 0.16832 },
    { ageMonths: 180, L: -0.3659, M: 52.97, S: 0.16524 },
    { ageMonths: 192, L: -0.3733, M: 57.47, S: 0.16071 },
    { ageMonths: 204, L: -0.3811, M: 61.56, S: 0.15546 },
    { ageMonths: 216, L: -0.3895, M: 65.11, S: 0.15012 },
  ],
};
