import type { AfterglowTendency } from "@elija-os/core/energy/energyModelV2";
import { resolveTwoAxis, type AfterBattery, type StartFeel } from "@elija-os/core/energy/twoAxisModel";

export type ItemTwoAxisInput = {
  startFeel: StartFeel;
  afterBattery: AfterBattery;
  afterglowOverride: AfterglowTendency | null;
};

/** Server write payload; completed and vetoed rows are blocked by the update query. */
export function itemTwoAxisUpdate(input: ItemTwoAxisInput) {
  const resolved = resolveTwoAxis({
    feel: input.startFeel,
    battery: input.afterBattery,
    afterglowOverride: input.afterglowOverride,
  });
  return {
    start_feel: input.startFeel,
    after_battery: input.afterBattery,
    afterglow_override: input.afterglowOverride,
    energy_step_v2: resolved.step,
    afterglow_tendency: resolved.afterglow,
    energy_delta: null,
  } as const;
}