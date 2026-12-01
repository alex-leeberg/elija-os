/**
 * Shared server-side gating helpers for the Agentic Heart Overhaul.
 *
 * Every cron / LLM call site should funnel through:
 *
 *   if (await isAiPaused(familyId)) return noop("ai-paused");
 *   if (!(await isModuleEnabled(familyId, "memory_consolidation"))) return noop("disabled");
 *   await withAiBudget(familyId, "memory_consolidation", estCents, async () => { ... });
 *
 * - isAiPaused checks `family_settings.ai_paused_until > now()`.
 * - isModuleEnabled checks `agent_goals.enabled = true` and that
 *   `paused_by_budget_at IS NULL` (auto-resumed by the monthly reset job).
 * - withAiBudget runs the body, charges `actualCents` against
 *   `agent_goals.spent_cents_current_month`, and auto-pauses the module if
 *   the spend would cross `monthly_budget_cents` (budget=0 → unlimited).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  computePostSpend,
  evaluateBudgetPreflight,
} from "@elija-os/core/wallet/budgetDecision";
import { fishToCents, fixedFishFor } from "@elija-os/core/pricing/fishRates";
import { SPEND_LEDGER_KIND } from "@elija-os/core/billing/walletKinds";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertSandboxAllowed } from "@/server/demoSandbox.server";
import { assertWalletHasFishOrHibernate } from "@/server/hibernationResponse.server";


export type ModuleSlug = string;

export async function isAiPaused(familyId: string): Promise<boolean> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("family_settings")
    .select("ai_paused_until")
    .eq("family_id", familyId)
    .maybeSingle();
  const until = data?.ai_paused_until ? new Date(data.ai_paused_until).getTime() : 0;
  return until > Date.now();
}

export async function isModuleEnabled(familyId: string, slug: ModuleSlug): Promise<boolean> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("agent_goals")
    .select("enabled, paused_by_budget_at, is_deleted")
    .eq("family_id", familyId)
    .eq("slug", slug)
    .maybeSingle();
  if (!data || data.is_deleted) return false;
  if (!data.enabled) return false;
  if (data.paused_by_budget_at) return false;
  return true;
}

export type BudgetResult<T> =
  | { ok: true; result: T; spentCents: number; pausedByBudget: boolean }
  | {
      ok: false;
      reason: "over-budget" | "module-disabled" | "ai-paused" | "empty-wallet" | "sandbox-blocked";
    };

/** Current Fisch balance for a family (never negative). */
export async function getWalletBalance(familyId: string): Promise<number> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("wallet_balance")
    .select("fish_balance")
    .eq("family_id", familyId)
    .maybeSingle();
  return Math.max(0, Number(data?.fish_balance ?? 0));
}

/**
 * Runs `fn`, then charges the FIXED fish price of `slug` (see
 * `pricing/fishRates`) against the module's monthly spend and the family
 * wallet. Returns `{ ok: false, reason }` BEFORE running fn when the module
 * is disabled, over its monthly allowance, or the wallet cannot cover the
 * fixed price. Free actions (0 🐟) never touch the wallet.
 *
 * `legacyEstimatedCents` and `legacyActualCents` are accepted for call-site
 * compatibility and deliberately ignored: pricing is fixed, not measured.
 */
export async function withAiBudget<T>(
  familyId: string,
  slug: ModuleSlug,
  legacyEstimatedCents: number,
  fn: () => Promise<T>,
  legacyActualCents?: (result: T) => number,
): Promise<BudgetResult<T>> {
  void legacyEstimatedCents;
  void legacyActualCents;
  // The public sandbox must never spend real AI credits.
  assertSandboxAllowed(familyId, "ai-spend");
  if (await isAiPaused(familyId)) return { ok: false, reason: "ai-paused" };

  const client = supabaseAdmin as any;
  const { data: goal } = await client
    .from("agent_goals")
    .select("id, enabled, paused_by_budget_at, monthly_budget_cents, spent_cents_current_month, is_deleted")
    .eq("family_id", familyId)
    .eq("slug", slug)
    .maybeSingle();
  if (!goal) {
    return { ok: false, reason: "module-disabled" };
  }
  const balance = await getWalletBalance(familyId);
  const preflight = evaluateBudgetPreflight({
    enabled: !!goal.enabled,
    pausedByBudget: !!goal.paused_by_budget_at,
    isDeleted: !!goal.is_deleted,
    monthlyBudgetCents: Number(goal.monthly_budget_cents ?? 0),
    spentCentsCurrentMonth: Number(goal.spent_cents_current_month ?? 0),
    walletFishBalance: balance,
    moduleSlug: slug,
  });
  if (!preflight.ok) {
    if (preflight.shouldAutoPause) {
      await client
        .from("agent_goals")
        .update({ paused_by_budget_at: new Date().toISOString() })
        .eq("id", goal.id);
    }
    return { ok: false, reason: preflight.reason };
  }

  const result = await fn();
  const post = computePostSpend({
    spentCentsCurrentMonth: Number(goal.spent_cents_current_month ?? 0),
    monthlyBudgetCents: Number(goal.monthly_budget_cents ?? 0),
    chargeFish: fixedFishFor(slug),
  });
  try {
    await client
      .from("agent_goals")
      .update({
        spent_cents_current_month: post.newSpentCents,
        paused_by_budget_at: post.willPause ? new Date().toISOString() : null,
      })
      .eq("id", goal.id);
    // Debit the wallet — negative deltas represent AI spend.
    // `kind` MUST be a constraint-legal value (see walletKinds.ts); the
    // historical "ai_spend" was silently rejected by the CHECK constraint.
    if (post.chargedFish > 0) {
      // Monthly fair-use pot first, then extra (`wallet_spend`, serialised per family).
      await client.rpc("wallet_spend", {
        p_family_id: familyId,
        p_fish: post.chargedFish,
        p_module_slug: slug,
        p_metadata: { kind: SPEND_LEDGER_KIND },
      });
    }
  } catch {
    /* best-effort */
  }
  return { ok: true, result, spentCents: post.newSpentCents, pausedByBudget: post.willPause };
}


/* ------------------------------------------------------------------ */
/* One-off premium actions (symbol generation, OCR, …)                  */
/* ------------------------------------------------------------------ */

/**
 * Gate a one-off premium action on the wallet BEFORE running it.
 *
 * The price comes from the single pricing table (`FISH_PRICES`), so the
 * gate and the label on the button can never drift. Free actions
 * (0 🐟 — chat, rule-based work) bypass the wallet entirely, as
 * documented in `pricing/fishRates`.
 *
 * Throws the shared 402 hibernation `Response` when the wallet cannot
 * cover the price, so the client renders a Winterschlaf notice instead
 * of a red error toast.
 *
 * @returns the fixed price in fish (0 when the action is free).
 */
export async function assertFishForAction(
  familyId: string,
  slug: ModuleSlug,
): Promise<number> {
  const price = fixedFishFor(slug, 0);
  if (price <= 0) return 0;
  // The public sandbox must never spend real AI credits.
  assertSandboxAllowed(familyId, "ai-spend");
  await assertWalletHasFishOrHibernate(familyId, { minFish: price });
  return price;
}

/** Gate a variable-price action (price decided by the caller, e.g. image model). */
export async function assertFishAmount(familyId: string, price: number): Promise<number> {
  if (price <= 0) return 0;
  assertSandboxAllowed(familyId, "ai-spend");
  await assertWalletHasFishOrHibernate(familyId, { minFish: price });
  return price;
}

/** Debit a variable-price action. Call only after success. */
export async function chargeFishAmount(
  familyId: string,
  slug: ModuleSlug,
  price: number,
  metadata: Record<string, unknown> = {},
): Promise<number> {
  if (price <= 0) return 0;
  const { error } = await (supabaseAdmin as any).rpc("wallet_spend", {
    p_family_id: familyId,
    p_fish: price,
    p_module_slug: slug,
    p_metadata: { source: "one-off-action", ...metadata },
  });
  if (error) console.error("[chargeFishAmount] ledger-insert-failed", { slug, message: error.message });
  return price;
}

/**
 * Debit the fixed fish price of a one-off premium action.
 *
 * MUST be called only after the action succeeded — a failed or upstream
 * 402'd generation never charges the family. Writes exactly one
 * constraint-legal `spend` row with the 10-cent bookkeeping mirror.
 *
 * @returns the fish actually charged (0 for free actions).
 */
export async function chargeFixedFish(
  familyId: string,
  slug: ModuleSlug,
): Promise<number> {
  const price = fixedFishFor(slug, 0);
  if (price <= 0) return 0;
  const client = supabaseAdmin as any;
  const { error } = await client.rpc("wallet_spend", {
    p_family_id: familyId,
    p_fish: price,
    p_module_slug: slug,
    p_metadata: { source: "one-off-action" },
  });
  if (error) {
    console.error("[chargeFixedFish] ledger-insert-failed", {
      slug,
      message: error.message,
    });
  }
  return price;
}
