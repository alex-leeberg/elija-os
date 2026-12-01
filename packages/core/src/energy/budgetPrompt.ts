/**
 * budgetPrompt — renders the Energy Ledger as a prompt block for the planner.
 *
 * The Bear must plan inside the same account the parents see: it gets the
 * charge it starts from, what the already-planned items cost, and the hard
 * rule that the projected charge must never hit the floor.
 *
 * React-free and dependency-free.
 */

import {
  ENERGY_STEP_V2_DELTA,
  ENERGY_STEP_V2_GLYPH,
  ENERGY_STEP_V2_ORDER,
  energyStepV2FromDelta,
} from "./energyModelV2";
import { ENERGY_FLOOR } from "./ledger";
import { START_FEEL_EMOJI, TRANSITION_COST, type StartFeel } from "./twoAxisModel";
export { ENERGY_FLOOR } from "./ledger";

export type EnergyBudgetItem = {
  label?: string | null;
  startTime?: string | null;
  delta: number;
  /** Hard-start transition cost already included in the plan (≤ 0). */
  transitionCost?: number | null;
  startFeel?: StartFeel | null;
};

export type EnergyBudgetInput = {
  /** Charge available at the start of the planning window (0..100). */
  currentCharge: number | null | undefined;
  /** Projected charge at the end of the day with the current plan. */
  endCharge?: number | null;
  /** Already-planned items in wall-clock order. */
  existing?: ReadonlyArray<EnergyBudgetItem>;
  /** Label of the item where the account currently runs empty. */
  tippingPointLabel?: string | null;
  /** Tide Model: afterglow already collected today (points). */
  afterglow?: number | null;
  /** Tide Model: expected deduction from tomorrow's morning charge. */
  morningPenaltyTomorrow?: number | null;
  /** Tide Model: first item where demand piles up within 3 hours. */
  overheatLabel?: string | null;
  /** This family's own zero-demand activities — the only recovery to suggest. */
  regulatingLabels?: ReadonlyArray<string>;
};

const glyph = (delta: number) => ENERGY_STEP_V2_GLYPH[energyStepV2FromDelta(delta)];

const signed = (delta: number) => (delta > 0 ? `+${delta}` : `${delta}`);

/** Returns "" when there is no energy signal worth prompting about. */
export function buildEnergyBudgetBlock(input: EnergyBudgetInput): string {
  const current = input.currentCharge;
  if (typeof current !== "number" || !Number.isFinite(current)) return "";

  const lines: string[] = [
    "# ENERGY BUDGET (the child's energy account, 0–100)",
    `CURRENT CHARGE: ${Math.round(current)}`,
    typeof input.endCharge === "number"
      ? `PROJECTED AT END OF DAY (current plan): ${Math.round(input.endCharge)}`
      : null,
    input.tippingPointLabel
      ? `ALREADY CRITICAL AT: "${input.tippingPointLabel}" — schedule recovery before it.`
      : null,
    "",
    "COST SCALE (energy points per activity):",
    ...ENERGY_STEP_V2_ORDER.map(
      (step) => `- ${ENERGY_STEP_V2_GLYPH[step]} = ${signed(ENERGY_STEP_V2_DELTA[step])}`,
    ),
    "",
    "HARD-START TRANSITION COST (booked once on top of the activity when it starts):",
    `- ${START_FEEL_EMOJI.resists} resists = ${TRANSITION_COST.resists}`,
    `- ${START_FEEL_EMOJI.meltdown} meltdown = ${TRANSITION_COST.meltdown}`,
    "Before such an activity, plan an announcement and a short transition; never put two hard starts back to back.",
  ].filter((line): line is string => line !== null);

  const existing = (input.existing ?? []).filter((item) => Number.isFinite(item.delta));
  if (existing.length > 0) {
    lines.push("", "COST OF ALREADY-PLANNED ITEMS:");
    for (const item of existing) {
      lines.push(
        `- ${item.startTime ?? "??:??"} ${item.label ?? ""} → ${glyph(item.delta)} ${signed(item.delta)}` +
          (item.transitionCost && item.transitionCost < 0
            ? ` + hard start ${item.startFeel ? START_FEEL_EMOJI[item.startFeel] + " " : ""}${item.transitionCost}`
            : ""),
      );
    }
  }

  const tideLines: string[] = [];
  if (typeof input.afterglow === "number" && input.afterglow > 0)
    tideLines.push(`AFTERGLOW COLLECTED TODAY: ${Math.round(input.afterglow)} (demand under excitement; costs tomorrow morning)`);
  if (typeof input.morningPenaltyTomorrow === "number" && input.morningPenaltyTomorrow > 0)
    tideLines.push(`EXPECTED BILL TOMORROW MORNING: -${Math.round(input.morningPenaltyTomorrow)}`);
  if (input.overheatLabel)
    tideLines.push(`OVERHEAT BEFORE: "${input.overheatLabel}" — put a regulating block before it.`);
  const regulating = (input.regulatingLabels ?? []).filter(Boolean);
  if (regulating.length > 0)
    tideLines.push(`THIS CHILD REGULATES WITH (zero demand, loud is fine): ${regulating.map((l) => `"${l}"`).join(", ")}`);
  if (tideLines.length > 0) {
    lines.push("", "# TIDE MODEL (demand costs energy, not loudness)", ...tideLines);
    lines.push("Recovery means one of the regulating activities above — never a generic quiet room.");
  }

  lines.push(
    "",
    `RULE: the running charge must stay above ${ENERGY_FLOOR} at every point of the day.`,
    "If the plan would drop below that, choose recharging activities (rest, special interest, sensory calm) instead of further draining ones.",
    "Never stack two heavily draining activities back to back.",
  );

  return lines.join("\n");
}
