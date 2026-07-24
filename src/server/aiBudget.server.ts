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
import { supabaseAdmin } from "@/integrations/supabase/client.server";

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
      reason: "over-budget" | "module-disabled" | "ai-paused" | "empty-wallet";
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
 * Runs `fn`, then charges `actualCents()` against the module's monthly spend.
 * Returns `{ ok: false, reason: "over-budget" }` BEFORE running fn if the
 * module is already paused or at/over budget. Charging is best-effort:
 * a failed spend update never throws.
 */
export async function withAiBudget<T>(
  familyId: string,
  slug: ModuleSlug,
  estimatedCents: number,
  fn: () => Promise<T>,
  actualCents?: (result: T) => number,
): Promise<BudgetResult<T>> {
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
    estimatedCents,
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
    chargeCents: actualCents ? actualCents(result) : estimatedCents,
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
    if (post.chargedFish > 0) {
      await client.from("wallet_ledger").insert({
        family_id: familyId,
        kind: "ai_spend",
        module_slug: slug,
        cents_delta: -post.chargeCents,
        fish_delta: -post.chargedFish,
      });
    }
  } catch {
    /* best-effort */
  }
  return { ok: true, result, spentCents: post.newSpentCents, pausedByBudget: post.willPause };
}
