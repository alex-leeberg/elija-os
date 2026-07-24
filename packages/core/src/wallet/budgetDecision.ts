/**
 * Wave 4 extraction: pure decision helpers behind `withAiBudget`.
 *
 * The DB-facing wrapper (`src/server/aiBudget.server.ts`) still owns the
 * Supabase reads/writes — it can't move wholesale because it depends on
 * the tenant's `supabaseAdmin` client. The pure "should we run?" and
 * "should we auto-pause?" logic lives here so the kernel can reuse it
 * across future runtimes (Elija OS public tenant, tests, dry-runs) and
 * so it stays unit-testable without mocking the DB.
 *
 * `monthlyBudgetCents = 0` means unlimited (no per-module cap).
 */
import { centsToFish, estimatedFishFor } from "../pricing/fishRates";

export type BudgetPreflightInput = {
  enabled: boolean;
  pausedByBudget: boolean;
  isDeleted: boolean;
  monthlyBudgetCents: number;
  spentCentsCurrentMonth: number;
  estimatedCents: number;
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
  const estimatedFish = estimatedFishFor(input.moduleSlug, centsToFish(input.estimatedCents));

  if (input.isDeleted || !input.enabled || input.pausedByBudget) {
    return { ok: false, reason: "module-disabled", shouldAutoPause: false, estimatedFish };
  }
  const budget = Math.max(0, input.monthlyBudgetCents);
  const spent = Math.max(0, input.spentCentsCurrentMonth);
  const est = Math.max(0, input.estimatedCents);
  if (budget > 0 && spent + est > budget) {
    return { ok: false, reason: "over-budget", shouldAutoPause: true, estimatedFish };
  }
  if (input.walletFishBalance < estimatedFish) {
    return { ok: false, reason: "empty-wallet", shouldAutoPause: false, estimatedFish };
  }
  return { ok: true, estimatedFish };
}

export type PostSpendInput = {
  spentCentsCurrentMonth: number;
  monthlyBudgetCents: number;
  chargeCents: number;
};

export type PostSpendResult = {
  newSpentCents: number;
  chargeCents: number;
  chargedFish: number;
  willPause: boolean;
};

export function computePostSpend(input: PostSpendInput): PostSpendResult {
  const charge = Math.max(0, Math.round(input.chargeCents));
  const budget = Math.max(0, input.monthlyBudgetCents);
  const newSpent = Math.max(0, input.spentCentsCurrentMonth) + charge;
  const willPause = budget > 0 && newSpent >= budget;
  return {
    newSpentCents: newSpent,
    chargeCents: charge,
    chargedFish: centsToFish(charge),
    willPause,
  };
}
