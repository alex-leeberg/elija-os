/**
 * childChoiceInsight — turning the child's veto/choice counters into
 * something a parent can read and act on.
 *
 * Hard rule: we NEVER silently rewrite an activity's energy value. We only
 * ever produce a *proposal* with an explicit, human reason string. The parent
 * accepts it with one tap or ignores it forever.
 */
import type { ChildChoiceStat } from "./childChoice";

export type ChildChoiceInsight = {
  chosenCount: number;
  vetoCount: number;
  /** i18n key + values for the summary line; null when there is no data. */
  summary: { key: string; values: Record<string, number> } | null;
  /** Optional derived energy proposal. */
  energyProposal: ChildChoiceEnergyProposal | null;
};

export type ChildChoiceEnergyProposal = {
  from: number;
  to: number;
  /** i18n key explaining WHY, always rendered next to the proposal. */
  reasonKey: string;
  values: Record<string, number>;
};

const MIN_SIGNAL = 3;

function clampDelta(value: number): number {
  return Math.max(-3, Math.min(3, Math.round(value)));
}

/**
 * Proposal rules (deliberately conservative — one step at a time):
 *   - freely chosen >= 3 times with no veto and stored as draining
 *     ⇒ propose one step less draining.
 *   - vetoed >= 3 times and never chosen while stored as neutral/charging
 *     ⇒ propose one step more draining.
 */
export function proposeEnergyDelta(
  currentDelta: number | null | undefined,
  stat: ChildChoiceStat | undefined,
): ChildChoiceEnergyProposal | null {
  if (!stat) return null;
  const current = typeof currentDelta === "number" && Number.isFinite(currentDelta) ? currentDelta : 0;

  if (stat.chosenCount >= MIN_SIGNAL && stat.vetoCount === 0 && current < 0) {
    const to = clampDelta(current + 1);
    if (to === current) return null;
    return {
      from: current,
      to,
      reasonKey: "planner:childChoice.insight.reasonChosen",
      values: { chosen: stat.chosenCount },
    };
  }

  if (stat.vetoCount >= MIN_SIGNAL && stat.chosenCount === 0 && current >= 0) {
    const to = clampDelta(current - 1);
    if (to === current) return null;
    return {
      from: current,
      to,
      reasonKey: "planner:childChoice.insight.reasonVetoed",
      values: { vetoed: stat.vetoCount },
    };
  }

  return null;
}

export function buildChildChoiceInsight(
  currentDelta: number | null | undefined,
  stat: ChildChoiceStat | undefined,
): ChildChoiceInsight {
  const chosenCount = stat?.chosenCount ?? 0;
  const vetoCount = stat?.vetoCount ?? 0;
  return {
    chosenCount,
    vetoCount,
    summary:
      chosenCount === 0 && vetoCount === 0
        ? null
        : {
            key: "planner:childChoice.insight.summary",
            values: { chosen: chosenCount, vetoed: vetoCount },
          },
    energyProposal: proposeEnergyDelta(currentDelta, stat),
  };
}
