/** KiGGS LMS table types — shared by JSON data + lms.ts helpers. */

export type LmsRow = {
  /** Age in months (0 = birth). */
  ageMonths: number;
  /** Box-Cox power parameter (shape / skewness). */
  L: number;
  /** Median value at this age (kg or cm). */
  M: number;
  /** Coefficient of variation (spread). */
  S: number;
};

export type KiggsTable = {
  sex: "boys" | "girls";
  metric: "weight" | "height";
  unit: "kg" | "cm";
  source: string;
  rows: LmsRow[];
};
