/**
 * Monthly burn rate — how many fish the currently ACTIVE premium AI
 * modules cost per month.
 *
 * Pure on purpose: the Settings pill and the Brain Board must never
 * disagree about the number, and the balance (a wallet concept) must
 * never be confused with the burn rate (a subscription concept).
 */
import { MODULE_MONTHLY_FISH } from "./fishRates";

export type BurnRateModule = {
  enabled: boolean;
  isLlm: boolean;
  /** Roadmap rows are unbuilt ideas and never cost anything. */
  category?: string;
};

/** Fish per month for every enabled premium module. */
export function monthlyBurnFish(modules: readonly BurnRateModule[]): number {
  return modules.reduce((sum, module) => {
    if (!module.enabled || !module.isLlm) return sum;
    if (module.category === "roadmap") return sum;
    return sum + MODULE_MONTHLY_FISH;
  }, 0);
}
