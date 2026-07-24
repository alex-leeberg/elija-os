/**
 * "Fische" — the Elija OS pay-as-you-go currency.
 *
 * 1 🐟 = €0.01 of AI spend (a "penny-fish"). The Wallet/Ledger system
 * gates every LLM call: an empty wallet forces the manual planner
 * fallback instead of running the Agentic Heart.
 *
 * Placeholder Stripe integration will drop in later via cross-project
 * knowledge transfer (see PO note in the epic).
 */

export const EUR_PER_FISH = 0.01;

/** Convert a cents delta into a fish delta (1:1 today). */
export function centsToFish(cents: number): number {
  return Math.max(0, Math.round(cents));
}

/** Convert a whole-euro amount into fish. */
export function eurosToFish(eur: number): number {
  return Math.max(0, Math.round(eur / EUR_PER_FISH));
}

/**
 * Rough per-invocation fish estimate per module slug.
 * Used for preflight wallet gating (`withWalletGate`) BEFORE the LLM
 * actually runs. Real spend is charged post-hoc in cents via the ledger.
 *
 * Keep numbers conservative — better to bounce a call than to overdraw.
 */
export const MODULE_FISH_ESTIMATES: Record<string, number> = {
  memory_consolidation: 40,
  daily_retro: 30,
  routine_suggestions: 25,
  bear_chat: 15,
  medical_alerts: 20,
  planning_autofill: 35,
  symbol_generation: 60,
  ocr_extract: 25,
};

/** Fish preflight estimate; falls back to a safe default. */
export function estimatedFishFor(slug: string, fallback = 20): number {
  return MODULE_FISH_ESTIMATES[slug] ?? fallback;
}
