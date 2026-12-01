/**
 * Pure decision helpers behind `withAiBudget`.
 *
 * The DB-facing wrapper (`src/server/aiBudget.server.ts`) still owns the
 * Supabase reads/writes — the pure "should we run?" and "what do we
 * charge?" logic lives here so it stays unit-testable without a DB.
 *
 * Pricing is FIXED per slug (see `pricing/fishRates`): we never charge a
 * measured API cost. `monthlyBudgetCents = 0` means unlimited, and stored
 * budget cents map 1:1 onto fish at 10 cents each (200 cents = 20 🐟).
 */
import { fishToCents, fixedFishFor } from "../pricing/fishRates";

export type BudgetPreflightInput = {
  enabled: boolean;
  pausedByBudget: boolean;
  isDeleted: boolean;
  monthlyBudgetCents: number;
  spentCentsCurrentMonth: number;
  walletFishBalance: number;
  moduleSlug: string;
};

export type BudgetPreflight =
  | { ok: true; estimatedFish: number }
  | {
      ok: false;
      reason: "module-disabled" | "over-budget" | "empty-wallet";
      shouldAutoPause: boolean;
      estimatedFish: number;
    };

export function evaluateBudgetPreflight(input: BudgetPreflightInput): BudgetPreflight {
  const estimatedFish = fixedFishFor(input.moduleSlug);
  const estimatedCents = fishToCents(estimatedFish);

  if (input.isDeleted || !input.enabled || input.pausedByBudget) {
    return { ok: false, reason: "module-disabled", shouldAutoPause: false, estimatedFish };
  }
  const budget = Math.max(0, input.monthlyBudgetCents);
  const spent = Math.max(0, input.spentCentsCurrentMonth);
  if (budget > 0 && spent + estimatedCents > budget) {
    return { ok: false, reason: "over-budget", shouldAutoPause: true, estimatedFish };
  }
  // Free actions never touch the wallet — the bear always talks back.
  if (estimatedFish > 0 && input.walletFishBalance < estimatedFish) {
    return { ok: false, reason: "empty-wallet", shouldAutoPause: false, estimatedFish };
  }
  return { ok: true, estimatedFish };
}

export type PostSpendInput = {
  spentCentsCurrentMonth: number;
  monthlyBudgetCents: number;
  /** Fixed fish price of the action just performed. */
  chargeFish: number;
};

export type PostSpendResult = {
  newSpentCents: number;
  chargeCents: number;
  chargedFish: number;
  willPause: boolean;
};

export function computePostSpend(input: PostSpendInput): PostSpendResult {
  const chargedFish = Math.max(0, Math.round(input.chargeFish));
  const chargeCents = fishToCents(chargedFish);
  const budget = Math.max(0, input.monthlyBudgetCents);
  const newSpent = Math.max(0, input.spentCentsCurrentMonth) + chargeCents;
  const willPause = budget > 0 && newSpent >= budget;
  return { newSpentCents: newSpent, chargeCents, chargedFish, willPause };
}
