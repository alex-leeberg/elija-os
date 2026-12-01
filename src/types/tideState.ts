/** Das Gezeiten-Modell — afterglow and review state of one day. */
export type TideState = {
  /** Afterglow collected today (points). */
  afterglow: number;
  /** Expected deduction from tomorrow's morning charge. */
  morningPenaltyTomorrow: number;
  /** Deduction applied to TODAY's morning from yesterday's afterglow. */
  carryPenalty: number;
  /** True when `carryPenalty` was actually deducted (not when a manual start replaced it). */
  carryApplied?: boolean;
  /** The day the carried afterglow came from (yesterday, ISO date). */
  carryFromDate?: string;
  /** Up to three activities that left the most afterglow yesterday. */
  carryCauses?: Array<{ label: string; delta: number; afterglow: number }>;
  overheatLabel: string | null;
  afterglowFactor: number;
  /** Set when the factor was just re-learned this morning. */
  learnedFrom: number | null;
  /** Activities whose migrated battery/afterglow values a parent should confirm. */
  reviewConcepts: Array<{
    id: string;
    label: string;
    step?: "charge2" | "charge1" | "neutral" | "drain1" | "drain2" | null;
    afterglowTendency?: "none" | "may" | "often" | null;
    /** Exact value the activity carried before the v2 scale (for the reason line). */
    legacyDelta?: number | null;
    startFeel?: "loves" | "easy" | "nudge" | "resists" | "meltdown" | null;
    afterBattery?: "charged" | "recovered" | "same" | "tired" | "empty" | null;
    afterglowOverride?: "none" | "may" | "often" | null;
    /** Why the conversion suggested these answers (`key:count`). */
    reason?: string | null;
  }>;
};
