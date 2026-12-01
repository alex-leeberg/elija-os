/**
 * Energy model v2 — one forward-looking source of truth.
 *
 * Today, tomorrow and preference are deliberately separate:
 * - `EnergyStepV2` describes the typical battery effect today.
 * - `AfterglowTendency` describes whether an effect can arrive tomorrow.
 * - preference stays in child-choice / veto observations and never changes math.
 */

export const ENERGY_MODEL_V2_EPOCH = "2026-10-05";

export type EnergyStepV2 = "charge2" | "charge1" | "neutral" | "drain1" | "drain2";
export type AfterglowTendency = "none" | "may" | "often";

export const ENERGY_STEP_V2_ORDER: readonly EnergyStepV2[] = [
  "charge2",
  "charge1",
  "neutral",
  "drain1",
  "drain2",
];

export const ENERGY_STEP_V2_DELTA: Record<EnergyStepV2, number> = {
  charge2: 18,
  charge1: 9,
  neutral: 0,
  drain1: -9,
  drain2: -18,
};

export const ENERGY_STEP_V2_GLYPH: Record<EnergyStepV2, string> = {
  charge2: "++",
  charge1: "+",
  neutral: "•",
  drain1: "−",
  drain2: "−−",
};

export const AFTERGLOW_TENDENCY_ORDER: readonly AfterglowTendency[] = ["none", "may", "often"];
export const AFTERGLOW_TENDENCY_WEIGHT: Record<AfterglowTendency, number> = {
  none: 0,
  may: 0.5,
  often: 1,
};

export const ENERGY_MODEL_V2 = {
  /** Maximum positive booking per 30-minute unit; keeps ++ and + distinct. */
  regulationCapPer30Minutes: 15,
  afterglowReliefRatio: 0.5,
  defaultAfterglowFactor: 0.3,
  minAfterglowFactor: 0.1,
  maxAfterglowFactor: 0.7,
  learningStep: 0.05,
  noveltyThreshold: 2,
  criticalFloor: 34,
  maxBooking: 40,
  maxMorningPenalty: 40,
} as const;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export function isEnergyStepV2(value: unknown): value is EnergyStepV2 {
  return typeof value === "string" && (ENERGY_STEP_V2_ORDER as readonly string[]).includes(value);
}

export function isAfterglowTendency(value: unknown): value is AfterglowTendency {
  return typeof value === "string" && (AFTERGLOW_TENDENCY_ORDER as readonly string[]).includes(value);
}

export function energyStepV2FromDelta(delta: number): EnergyStepV2 {
  if (!Number.isFinite(delta) || delta === 0) return "neutral";
  const candidates: readonly EnergyStepV2[] = delta > 0
    ? ["charge2", "charge1"]
    : ["drain1", "drain2"];
  return candidates.reduce((best, step) =>
    Math.abs(ENERGY_STEP_V2_DELTA[step] - delta) < Math.abs(ENERGY_STEP_V2_DELTA[best] - delta)
      ? step
      : best,
  );
}

export function energyDurationFactor(minutes: number | null | undefined): number {
  if (minutes == null || !Number.isFinite(minutes) || minutes <= 0) return 1;
  return clamp(minutes / 30, 0.5, 3);
}

/** Rare negative activities cost one step more; positive/neutral effects are never guessed away. */
export function effectiveEnergyStepV2(
  step: EnergyStepV2,
  occurrences30d?: number | null,
): EnergyStepV2 {
  if (occurrences30d == null || occurrences30d >= ENERGY_MODEL_V2.noveltyThreshold) return step;
  if (step === "drain1") return "drain2";
  return step;
}

export function energyBookingV2(input: {
  step: EnergyStepV2;
  durationMinutes?: number | null;
  occurrences30d?: number | null;
}): number {
  const step = effectiveEnergyStepV2(input.step, input.occurrences30d);
  let delta = ENERGY_STEP_V2_DELTA[step] * energyDurationFactor(input.durationMinutes);
  if (delta > 0) {
    delta = Math.min(
      delta,
      ENERGY_MODEL_V2.regulationCapPer30Minutes * energyDurationFactor(input.durationMinutes),
    );
  }
  return clamp(Math.round(delta), -ENERGY_MODEL_V2.maxBooking, ENERGY_MODEL_V2.maxBooking);
}

export type EnergyModelV2Item = {
  id: string;
  step: EnergyStepV2;
  afterglowTendency: AfterglowTendency;
  durationMinutes?: number | null;
  occurrences30d?: number | null;
  vetoed?: boolean;
};

export type EnergyModelV2Point = {
  id: string;
  step: EnergyStepV2;
  delta: number;
  afterglowAdded: number;
  charge: number;
  afterglow: number;
};

export function projectEnergyModelV2(input: {
  startCharge: number;
  startAfterglow?: number;
  items: EnergyModelV2Item[];
  afterglowFactor?: number;
}): {
  startCharge: number;
  endCharge: number;
  afterglow: number;
  morningPenalty: number;
  points: EnergyModelV2Point[];
} {
  let charge = clamp(input.startCharge, 0, 100);
  let afterglow = Math.max(0, input.startAfterglow ?? 0);
  const points: EnergyModelV2Point[] = [];
  for (const item of input.items) {
    if (item.vetoed) {
      points.push({ id: item.id, step: item.step, delta: 0, afterglowAdded: 0, charge, afterglow });
      continue;
    }
    const delta = energyBookingV2(item);
    const afterglowAdded = afterglowAddedV2({
      bookedDelta: delta,
      tendency: item.afterglowTendency,
      familyFactor: input.afterglowFactor,
    });
    afterglow += afterglowAdded;
    if (delta > 0 && item.afterglowTendency === "none") {
      afterglow = Math.max(0, afterglow - delta * ENERGY_MODEL_V2.afterglowReliefRatio);
    }
    charge = clamp(charge + delta, 0, 100);
    points.push({
      id: item.id,
      step: effectiveEnergyStepV2(item.step, item.occurrences30d),
      delta,
      afterglowAdded,
      charge: Math.round(charge),
      afterglow: Math.round(afterglow),
    });
  }
  const roundedAfterglow = Math.round(afterglow);
  return {
    startCharge: clamp(input.startCharge, 0, 100),
    endCharge: Math.round(charge),
    afterglow: roundedAfterglow,
    morningPenalty: morningPenaltyV2(roundedAfterglow),
    points,
  };
}

export function afterglowAddedV2(input: {
  bookedDelta: number;
  tendency: AfterglowTendency;
  familyFactor?: number;
}): number {
  const factor = clamp(
    input.familyFactor ?? ENERGY_MODEL_V2.defaultAfterglowFactor,
    ENERGY_MODEL_V2.minAfterglowFactor,
    ENERGY_MODEL_V2.maxAfterglowFactor,
  );
  return Math.round(Math.abs(input.bookedDelta) * AFTERGLOW_TENDENCY_WEIGHT[input.tendency] * factor);
}

export function morningPenaltyV2(afterglow: number): number {
  if (!Number.isFinite(afterglow) || afterglow <= 0) return 0;
  return Math.min(ENERGY_MODEL_V2.maxMorningPenalty, Math.round(afterglow));
}

export function learnAfterglowFactorV2(input: {
  current: number;
  predictedPenalty: number;
  observedPenalty: number;
}): number {
  const error = input.observedPenalty - input.predictedPenalty;
  const step = clamp(error / 200, -ENERGY_MODEL_V2.learningStep, ENERGY_MODEL_V2.learningStep);
  const next = clamp(
    input.current + step,
    ENERGY_MODEL_V2.minAfterglowFactor,
    ENERGY_MODEL_V2.maxAfterglowFactor,
  );
  return Math.round(next * 100) / 100;
}