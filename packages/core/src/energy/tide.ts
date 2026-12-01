/**
 * Das Gezeiten-Modell (The Tide Model) — energy accounting that knows the
 * day after.
 *
 * First principles:
 *  - Energy is spent on DEMAND (social expectation, thinking, waiting,
 *    unpredictability, unknown scripts) — not on loudness or movement.
 *  - Charging = zero demand with self-controlled input. For sensory seekers
 *    that can be wild (trampoline, bike, swing). Loud is not expensive.
 *  - High demand under arousal leaves an AFTERGLOW (Nachhall) that is paid
 *    later — typically the next morning ("boom and bust").
 *  - Motivation only decides whether the start works; it never changes cost.
 *
 * Parents maintain exactly ONE value per activity: its DemandLevel.
 * Everything else is derived. No AI — fixed, public constants only.
 *
 * Pure + React-free; tested in tide.test.ts.
 */

export type DemandLevel = "regulates" | "carries" | "demands" | "demandsHigh" | "floods";

/** Finished days before this key permanently retain their legacy bookings. */
export const TIDE_EPOCH = "2026-09-29";

export const DEMAND_ORDER: DemandLevel[] = [
  "regulates",
  "carries",
  "demands",
  "demandsHigh",
  "floods",
];

/** Signed points per 30 minutes. */
export const DEMAND_BASE_DELTA: Record<DemandLevel, number> = {
  regulates: 12,
  carries: -3,
  demands: -9,
  demandsHigh: -18,
  floods: -30,
};

export const TIDE = {
  /** Regulation charge is capped per hour (you cannot trampoline to 100). */
  regulationCapPerHour: 15,
  /** Regulation also drains afterglow at this ratio of its charge. */
  afterglowReliefRatio: 0.5,
  defaultAfterglowFactor: 0.3,
  minAfterglowFactor: 0.1,
  maxAfterglowFactor: 0.7,
  learningStep: 0.05,
  /** Seen fewer times than this in 30 days ⇒ unknown script ⇒ one level up. */
  noveltyThreshold: 2,
  overheatWindowMinutes: 180,
  overheatThreshold: 45,
  predictableBonus: 5,
  spontaneousChangeCost: 2,
  spontaneousChangeCap: 10,
  maxMorningPenalty: 40,
} as const;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function durationFactor(minutes: number | null | undefined): number {
  if (minutes == null || !Number.isFinite(minutes) || minutes <= 0) return 1;
  return clamp(minutes / 30, 0.5, 3);
}

/** Unknown script = one demand level more (regulating stays regulating). */
export function effectiveDemand(level: DemandLevel, occurrences30d?: number | null): DemandLevel {
  if (level === "regulates") return level;
  if (occurrences30d == null || occurrences30d >= TIDE.noveltyThreshold) return level;
  const idx = DEMAND_ORDER.indexOf(level);
  return DEMAND_ORDER[Math.min(DEMAND_ORDER.length - 1, idx + 1)]!;
}

export const leavesAfterglow = (level: DemandLevel) =>
  level === "demandsHigh" || level === "floods";

export type TideItem = {
  id: string;
  demand: DemandLevel;
  durationMinutes?: number | null;
  /** Minutes of day (Berlin) the item starts; used for the overheat window. */
  startMinutes?: number | null;
  occurrences30d?: number | null;
  vetoed?: boolean;
};

export type TidePoint = {
  id: string;
  demand: DemandLevel;
  delta: number;
  afterglowAdded: number;
  charge: number;
  afterglow: number;
  overheat: boolean;
};

export type TideProjection = {
  startCharge: number;
  endCharge: number;
  /** Afterglow left at midnight — the hidden bill. */
  afterglow: number;
  /** Predicted morning penalty for tomorrow. */
  morningPenalty: number;
  points: TidePoint[];
  /** First item where the 3h demand window overheats. */
  overheatId: string | null;
};

export function projectTide(input: {
  startCharge: number;
  startAfterglow?: number;
  items: TideItem[];
  afterglowFactor?: number;
  /** Day ran on plan (no spontaneous changes, pauses, refusals). */
  onPlan?: boolean;
  spontaneousChanges?: number;
}): TideProjection {
  const factor = clamp(
    input.afterglowFactor ?? TIDE.defaultAfterglowFactor,
    TIDE.minAfterglowFactor,
    TIDE.maxAfterglowFactor,
  );
  let charge = clamp(input.startCharge, 0, 100);
  let afterglow = Math.max(0, input.startAfterglow ?? 0);
  let overheatId: string | null = null;
  const window: { at: number; cost: number }[] = [];
  const points: TidePoint[] = [];

  for (const item of input.items) {
    if (item.vetoed) {
      points.push({ id: item.id, demand: item.demand, delta: 0, afterglowAdded: 0, charge, afterglow, overheat: false });
      continue;
    }
    const demand = effectiveDemand(item.demand, item.occurrences30d);
    const dur = durationFactor(item.durationMinutes);
    let delta = DEMAND_BASE_DELTA[demand] * dur;
    let afterglowAdded = 0;

    if (demand === "regulates") {
      const hours = Math.max(0.5, (item.durationMinutes ?? 30) / 60);
      delta = Math.min(delta, TIDE.regulationCapPerHour * hours);
      afterglow = Math.max(0, afterglow - delta * TIDE.afterglowReliefRatio);
    } else if (leavesAfterglow(demand)) {
      afterglowAdded = Math.abs(delta) * factor;
      afterglow += afterglowAdded;
    }

    let overheat = false;
    if (leavesAfterglow(demand) && item.startMinutes != null) {
      window.push({ at: item.startMinutes, cost: Math.abs(delta) });
      while (window.length && window[0]!.at < item.startMinutes - TIDE.overheatWindowMinutes) window.shift();
      const load = window.reduce((s, w) => s + w.cost, 0);
      if (load >= TIDE.overheatThreshold) {
        overheat = true;
        if (!overheatId) overheatId = item.id;
      }
    }

    delta = Math.round(delta);
    charge = clamp(charge + delta, 0, 100);
    points.push({
      id: item.id,
      demand,
      delta,
      afterglowAdded: Math.round(afterglowAdded),
      charge,
      afterglow: Math.round(afterglow),
      overheat,
    });
  }

  if (input.onPlan) charge = clamp(charge + TIDE.predictableBonus, 0, 100);
  const changes = Math.max(0, Math.round(input.spontaneousChanges ?? 0));
  charge = clamp(charge - Math.min(TIDE.spontaneousChangeCap, changes * TIDE.spontaneousChangeCost), 0, 100);

  const rounded = Math.round(afterglow);
  return {
    startCharge: clamp(input.startCharge, 0, 100),
    endCharge: Math.round(charge),
    afterglow: rounded,
    morningPenalty: morningPenaltyFromAfterglow(rounded),
    points,
    overheatId,
  };
}

export function morningPenaltyFromAfterglow(afterglow: number): number {
  if (!Number.isFinite(afterglow) || afterglow <= 0) return 0;
  return Math.min(TIDE.maxMorningPenalty, Math.round(afterglow));
}

/**
 * Learning without AI: compare yesterday's predicted penalty with what the
 * morning actually looked like (drop explained by nothing else) and nudge the
 * family's afterglow factor by at most one step.
 */
export function learnAfterglowFactor(input: {
  current: number;
  predictedPenalty: number;
  observedPenalty: number;
}): number {
  const error = input.observedPenalty - input.predictedPenalty;
  const step = clamp(error / 200, -TIDE.learningStep, TIDE.learningStep);
  const next = clamp(input.current + step, TIDE.minAfterglowFactor, TIDE.maxAfterglowFactor);
  return Math.round(next * 100) / 100;
}

/**
 * Legacy ladder → demand level. Positive legacy values never become
 * "regulates" automatically — joy is not proof of charging. They are flagged
 * for a one-tap parent review.
 */
export function demandFromLegacyDelta(delta: number | null | undefined): {
  demand: DemandLevel;
  needsReview: boolean;
} {
  const d = typeof delta === "number" && Number.isFinite(delta) ? delta : 0;
  if (d > 0) return { demand: "carries", needsReview: true };
  if (d <= -30) return { demand: "floods", needsReview: false };
  if (d <= -18) return { demand: "demandsHigh", needsReview: false };
  if (d <= -9) return { demand: "demands", needsReview: false };
  return { demand: "carries", needsReview: false };
}

export const isDemandLevel = (value: unknown): value is DemandLevel =>
  typeof value === "string" && (DEMAND_ORDER as string[]).includes(value);

/**
 * Ledger bridge: the signed delta a single row books under the Tide Model.
 * Same math as `projectTide` (duration, novelty, regulation cap) so the bar
 * and the afterglow forecast never disagree.
 */
export function tideDelta(input: {
  demand: DemandLevel;
  durationMinutes?: number | null;
  occurrences30d?: number | null;
}): number {
  const demand = effectiveDemand(input.demand, input.occurrences30d);
  let delta = DEMAND_BASE_DELTA[demand] * durationFactor(input.durationMinutes);
  if (demand === "regulates") {
    const hours = Math.max(0.5, (input.durationMinutes ?? 30) / 60);
    delta = Math.min(delta, TIDE.regulationCapPerHour * hours);
  }
  return Math.max(-40, Math.min(40, Math.round(delta)));
}

/**
 * Observed morning penalty for learning: how far the logbook-based morning
 * charge fell short of a full 100. Clamped to the same range as the forecast.
 */
export function observedMorningPenalty(morningCharge: number | null | undefined): number | null {
  if (morningCharge == null || !Number.isFinite(morningCharge)) return null;
  return Math.max(0, Math.min(TIDE.maxMorningPenalty, Math.round(100 - morningCharge)));
}
