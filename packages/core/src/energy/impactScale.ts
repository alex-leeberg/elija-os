/**
 * Energy impact scale — the single signed number the parents actually see.
 *
 * One activity = one step on a 6-step ladder. The ladder is derived from the
 * fields we already store (`energy_impact` × `cognitive_load`) so every
 * existing activity has a sensible value on day one, and parents override it
 * with a single tap.
 *
 * Keep this file React-free and dependency-free.
 */

export type EnergyStep = "charge2" | "charge1" | "neutral" | "drain1" | "drain2" | "drain3";

export const ENERGY_STEP_ORDER: EnergyStep[] = [
  "charge2",
  "charge1",
  "neutral",
  "drain1",
  "drain2",
  "drain3",
];

/** Signed energy points per step (account runs 0..100). */
export const ENERGY_STEP_DELTA: Record<EnergyStep, number> = {
  charge2: 18,
  charge1: 9,
  neutral: 0,
  drain1: -9,
  drain2: -18,
  drain3: -30,
};

/** Compact glyph shown on plan cards. */
export const ENERGY_STEP_GLYPH: Record<EnergyStep, string> = {
  charge2: "++",
  charge1: "+",
  neutral: "•",
  drain1: "−",
  drain2: "−−",
  drain3: "−−−",
};

export type EnergyImpactField = "charge" | "drain" | "neutral" | null | undefined;
export type CognitiveLoadField = 1 | 2 | 3 | null | undefined;

/** Nearest step for an arbitrary signed delta. */
export function stepFromDelta(delta: number): EnergyStep {
  let best: EnergyStep = "neutral";
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const step of ENERGY_STEP_ORDER) {
    const distance = Math.abs(ENERGY_STEP_DELTA[step] - delta);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = step;
    }
  }
  return best;
}

/**
 * Display step for an already-booked signed value.
 *
 * Tide values are continuous rather than limited to the legacy ladder. A
 * small debit such as `carries = -3` must therefore never snap to the neutral
 * glyph merely because zero is numerically closer.
 */
export function displayStepFromDelta(delta: number): EnergyStep {
  if (!Number.isFinite(delta) || delta === 0) return "neutral";
  const candidates: EnergyStep[] = delta > 0
    ? ["charge2", "charge1"]
    : ["drain1", "drain2", "drain3"];
  return candidates.reduce((best, step) =>
    Math.abs(ENERGY_STEP_DELTA[step] - delta) < Math.abs(ENERGY_STEP_DELTA[best] - delta)
      ? step
      : best,
  );
}

/** Exact compact ledger label used when a sum must stay auditable. */
export function signedEnergyLabel(delta: number): string {
  if (!Number.isFinite(delta) || delta === 0) return "0";
  return `${delta > 0 ? "+" : "−"}${Math.abs(Math.round(delta))}`;
}

export function deltaFromStep(step: EnergyStep): number {
  return ENERGY_STEP_DELTA[step];
}

/**
 * Legacy derivation: charge/neutral/drain × cognitive load 1..3.
 * `null` load is treated as medium (2), matching the planner prompt contract.
 */
export function deriveEnergyStep(
  energyImpact: EnergyImpactField,
  cognitiveLoad: CognitiveLoadField,
): EnergyStep {
  const load = cognitiveLoad === 1 || cognitiveLoad === 3 ? cognitiveLoad : 2;
  if (energyImpact === "charge") return load === 1 ? "charge2" : "charge1";
  if (energyImpact === "drain") {
    if (load === 3) return "drain3";
    if (load === 2) return "drain2";
    return "drain1";
  }
  // neutral / unknown: heavy cognitive load still costs something.
  if (load === 3) return "drain2";
  if (load === 2) return "drain1";
  return "neutral";
}

/**
 * Effective delta for a planned item: explicit override wins, otherwise the
 * legacy derivation.
 */
export function effectiveEnergyDelta(input: {
  energyDelta?: number | null;
  energyImpact?: EnergyImpactField;
  cognitiveLoad?: CognitiveLoadField;
}): number {
  if (typeof input.energyDelta === "number" && Number.isFinite(input.energyDelta)) {
    return Math.max(-40, Math.min(40, Math.round(input.energyDelta)));
  }
  return deltaFromStep(deriveEnergyStep(input.energyImpact, input.cognitiveLoad));
}
