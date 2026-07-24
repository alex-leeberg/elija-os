/**
 * Pure readiness math — used by /admin/live drawer + planner energy ledger.
 *
 * Inputs come from last night's sleep aggregate (already mapped from
 * `sleep_phase` / `sleep_score` rows) and HRV baseline (14d mean). Output is a
 * 0..100 score plus a recommended cognitive-load cap that the executive
 * scaffold cron can clamp to.
 *
 * Tested in morningReadiness.test.ts — keep this file React-free.
 */

export type ReadinessInput = {
  /** Total sleep minutes last night (sum of non-awake stages). */
  sleepMinutes: number | null;
  /** Deep-sleep minutes last night, if known. */
  deepMinutes?: number | null;
  /** Apple Sleep Score (0..100) if user has Sleep+ subscription. */
  sleepScore?: number | null;
  /** Last night's morning HRV (SDNN, ms). */
  hrvLast?: number | null;
  /** Trailing 14-day HRV mean (ms). */
  hrvBaseline?: number | null;
};

export type ReadinessResult = {
  /** 0..100, integer. */
  score: number;
  /** Cognitive-load ceiling for today. */
  cap: "low" | "normal" | "high";
  /** Short reason codes, ordered by impact. UI can map to i18n. */
  reasons: string[];
};

const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));

export function computeMorningReadiness(input: ReadinessInput): ReadinessResult {
  const reasons: string[] = [];
  let score = 70;

  // --- Sleep duration ---
  if (input.sleepMinutes != null) {
    if (input.sleepMinutes < 420) {
      score -= 40;
      reasons.push("sleep_severely_short", "sleep_short");
    } else if (input.sleepMinutes < 480) {
      score -= 25;
      reasons.push("sleep_short");
    } else if (input.sleepMinutes < 540) {
      score -= 10;
      reasons.push("sleep_below_target");
    } else if (input.sleepMinutes >= 600) {
      score += 5;
      reasons.push("sleep_great");
    }
  } else {
    reasons.push("sleep_unknown");
  }

  // --- Deep-sleep ratio ---
  if (
    input.deepMinutes != null &&
    input.sleepMinutes != null &&
    input.sleepMinutes > 0
  ) {
    const ratio = input.deepMinutes / input.sleepMinutes;
    if (ratio < 0.13) {
      score -= 10;
      reasons.push("deep_low");
    }
  }

  // --- Apple Sleep Score (weighted blend) ---
  if (input.sleepScore != null) {
    score = Math.round(score * 0.6 + input.sleepScore * 0.4);
  }

  // --- HRV vs baseline ---
  if (input.hrvLast != null && input.hrvBaseline != null && input.hrvBaseline > 0) {
    const ratio = input.hrvLast / input.hrvBaseline;
    if (ratio < 0.75) {
      score -= 15;
      reasons.push("hrv_low");
    } else if (ratio < 0.9) {
      score -= 5;
      reasons.push("hrv_below_baseline");
    } else if (ratio > 1.1) {
      score += 5;
      reasons.push("hrv_high");
    }
  }

  score = clamp(Math.round(score), 0, 100);

  let cap: ReadinessResult["cap"];
  if (score < 40) cap = "low";
  else if (score < 70) cap = "normal";
  else cap = "high";

  return { score, cap, reasons };
}
