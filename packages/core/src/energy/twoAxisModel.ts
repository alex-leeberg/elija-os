/**
 * Two-axis energy model — the only parent input for activity energy.
 *
 * Parents answer two questions they know with closed eyes:
 *  1. Start feel: how does the child react when it should begin?
 *  2. Battery afterwards: how does the child come out of it?
 *
 * The energy label (`EnergyStepV2`) follows the battery axis 1:1 so the
 * ledger, projection and critical floor keep reading the same numbers. The
 * afterglow is computed from the combination; a manual override wins.
 *
 * Mirrored in SQL by `public.energy_two_axis_*` (migration 0021) — keep both
 * in sync; `twoAxisModel.test.ts` pins the table.
 */
import type { AfterglowTendency, EnergyStepV2 } from "./energyModelV2";

export type StartFeel = "loves" | "easy" | "nudge" | "resists" | "meltdown";
export type AfterBattery = "charged" | "recovered" | "same" | "tired" | "empty";

export const START_FEEL_ORDER: readonly StartFeel[] = [
  "loves",
  "easy",
  "nudge",
  "resists",
  "meltdown",
];
export const AFTER_BATTERY_ORDER: readonly AfterBattery[] = [
  "charged",
  "recovered",
  "same",
  "tired",
  "empty",
];

export const START_FEEL_EMOJI: Record<StartFeel, string> = {
  loves: "🤩",
  easy: "🙂",
  nudge: "😐",
  resists: "😣",
  meltdown: "💥",
};

export const AFTER_BATTERY_EMOJI: Record<AfterBattery, string> = {
  charged: "🔋🔋",
  recovered: "🔋",
  same: "⚪",
  tired: "🪫",
  empty: "🪫🪫",
};

const BATTERY_TO_STEP: Record<AfterBattery, EnergyStepV2> = {
  charged: "charge2",
  recovered: "charge1",
  same: "neutral",
  tired: "drain1",
  empty: "drain2",
};

export function isStartFeel(v: unknown): v is StartFeel {
  return typeof v === "string" && (START_FEEL_ORDER as readonly string[]).includes(v);
}
export function isAfterBattery(v: unknown): v is AfterBattery {
  return typeof v === "string" && (AFTER_BATTERY_ORDER as readonly string[]).includes(v);
}

export function stepFromBattery(battery: AfterBattery): EnergyStepV2 {
  return BATTERY_TO_STEP[battery];
}

export function batteryFromStep(step: EnergyStepV2 | null | undefined): AfterBattery {
  const hit = (Object.keys(BATTERY_TO_STEP) as AfterBattery[]).find(
    (b) => BATTERY_TO_STEP[b] === step,
  );
  return hit ?? "same";
}

const JOY: readonly StartFeel[] = ["loves", "easy"];
const HARD_START: readonly StartFeel[] = ["resists", "meltdown"];

/** Discrepancy rule: joy masking a drained battery is the price paid tomorrow. */
export function deriveAfterglowTwoAxis(feel: StartFeel, battery: AfterBattery): AfterglowTendency {
  if (JOY.includes(feel) && (battery === "tired" || battery === "empty")) return "often";
  if (feel === "meltdown" && battery === "empty") return "often";
  if (battery === "empty") return "may";
  if (battery === "tired" && HARD_START.includes(feel)) return "may";
  return "none";
}

export type TwoAxisInsightKey =
  | "maskedDrain"
  | "hardStartCalming"
  | "pureRegulation"
  | "dutyDrain"
  | "overload"
  | "neutral";

export type TwoAxisResult = {
  step: EnergyStepV2;
  afterglow: AfterglowTendency;
  computedAfterglow: AfterglowTendency;
  afterglowOverridden: boolean;
  insight: TwoAxisInsightKey;
  /** Earlier announcement helps; display-only hint, never booked. */
  transitionHint: boolean;
};

export function resolveTwoAxis(input: {
  feel: StartFeel;
  battery: AfterBattery;
  afterglowOverride?: AfterglowTendency | null;
}): TwoAxisResult {
  const step = stepFromBattery(input.battery);
  const computedAfterglow = deriveAfterglowTwoAxis(input.feel, input.battery);
  const afterglow = input.afterglowOverride ?? computedAfterglow;
  const joy = JOY.includes(input.feel);
  const hard = HARD_START.includes(input.feel);
  const drained = input.battery === "tired" || input.battery === "empty";
  const charging = input.battery === "charged" || input.battery === "recovered";
  const insight: TwoAxisInsightKey =
    joy && drained
      ? "maskedDrain"
      : hard && charging
        ? "hardStartCalming"
        : joy && charging
          ? "pureRegulation"
          : input.feel === "meltdown" && drained
            ? "overload"
            : drained
              ? "dutyDrain"
              : "neutral";
  return {
    step,
    afterglow,
    computedAfterglow,
    afterglowOverridden:
      input.afterglowOverride != null && input.afterglowOverride !== computedAfterglow,
    insight,
    transitionHint: hard,
  };
}

/**
 * Transition cost — a hard START costs energy before the activity even begins
 * (announcing, persuading, co-regulating). Booked once per completed activity,
 * independent of duration, never on a veto, never as extra afterglow.
 * Days before `TRANSITION_COST_EPOCH` keep their original numbers.
 */
export const TRANSITION_COST_EPOCH = "2026-10-06";
export const TRANSITION_COST: Record<StartFeel, number> = {
  loves: 0,
  easy: 0,
  nudge: 0,
  resists: -3,
  meltdown: -6,
};

export function transitionCostFor(
  feel: StartFeel | null | undefined,
  planDate?: string | null,
): number {
  if (!feel || !isStartFeel(feel)) return 0;
  if (planDate && planDate < TRANSITION_COST_EPOCH) return 0;
  return TRANSITION_COST[feel];
}
