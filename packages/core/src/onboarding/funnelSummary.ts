/**
 * funnelSummary — "do buyers actually get through the guided setup?"
 *
 * Pure projection over one row per paying family. A family that paid and has
 * not finished within a day is a support case, not a statistic, so it is
 * flagged explicitly.
 */
import { onboardingProgress } from "./onboardingProgress";
import type { OnboardingStepId } from "./onboardingSteps";

export const FUNNEL_STALE_HOURS = 24;

export type FunnelRow = {
  familyId: string;
  familyName: string | null;
  email: string | null;
  paidAt: string | null;
  currentStep: string | null;
  completedSteps: readonly string[] | null;
  skippedSteps: readonly string[] | null;
  completedAt: string | null;
};

export type FunnelEntry = {
  familyId: string;
  familyName: string | null;
  email: string | null;
  paidAt: string | null;
  step: OnboardingStepId;
  percent: number;
  isComplete: boolean;
  skipped: OnboardingStepId[];
  completedAt: string | null;
  hoursSincePaid: number | null;
  /** Paid, unfinished and older than the stale window. */
  stalled: boolean;
};

export type FunnelSummary = {
  entries: FunnelEntry[];
  totals: { paid: number; completed: number; inProgress: number; stalled: number };
};

function hoursBetween(fromIso: string | null, nowIso: string): number | null {
  if (!fromIso) return null;
  const from = Date.parse(fromIso);
  const now = Date.parse(nowIso);
  if (!Number.isFinite(from) || !Number.isFinite(now)) return null;
  return Math.max(0, (now - from) / 3_600_000);
}

export function summarizeFunnel(rows: readonly FunnelRow[], nowIso: string): FunnelSummary {
  const entries = rows.map((row): FunnelEntry => {
    const progress = onboardingProgress({
      currentStep: row.currentStep,
      completedSteps: row.completedSteps,
      skippedSteps: row.skippedSteps,
      completedAt: row.completedAt,
    });
    const hoursSincePaid = hoursBetween(row.paidAt, nowIso);
    return {
      familyId: row.familyId,
      familyName: row.familyName,
      email: row.email,
      paidAt: row.paidAt,
      step: progress.step,
      percent: progress.percent,
      isComplete: progress.isComplete,
      skipped: progress.skipped,
      completedAt: row.completedAt,
      hoursSincePaid,
      stalled:
        !progress.isComplete &&
        Boolean(row.paidAt) &&
        (hoursSincePaid ?? 0) >= FUNNEL_STALE_HOURS,
    };
  });

  // Stalled cases first, then the newest purchases.
  entries.sort((a, b) => {
    if (a.stalled !== b.stalled) return a.stalled ? -1 : 1;
    return (b.paidAt ?? "").localeCompare(a.paidAt ?? "");
  });

  return {
    entries,
    totals: {
      paid: entries.length,
      completed: entries.filter((entry) => entry.isComplete).length,
      inProgress: entries.filter((entry) => !entry.isComplete && !entry.stalled).length,
      stalled: entries.filter((entry) => entry.stalled).length,
    },
  };
}
