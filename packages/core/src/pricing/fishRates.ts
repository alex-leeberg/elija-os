/**
 * "Fische" — the Elija OS premium AI currency.
 *
 * ## The 10-cent rule
 *
 * 1 🐟 = 10 Euro-cents. A €10 package therefore grants exactly 100 🐟.
 * This is deliberately NOT the raw API cost: the gap between what a fish
 * costs us and what a fish costs the family is the product margin.
 *
 * ## Fixed prices, never fractions
 *
 * Features cost a fixed, integer number of fish. We never show measured
 * token spend, fractional cents, or Euro amounts on a feature — only 🐟.
 * Real currency appears exclusively on the purchase packages in the
 * Reward Center drawer.
 *
 * Free (rule-based or engagement-critical) actions are priced at 0 🐟 and
 * bypass the wallet gate entirely — talking to the bear must never cost.
 */

/** Cents backing a single fish. The margin lever. */
export const CENTS_PER_FISH = 10;

/** Euro value of one fish (0.10 €). */
export const EUR_PER_FISH = CENTS_PER_FISH / 100;

/** Fish → cents (bookkeeping mirror for the ledger). */
export function fishToCents(fish: number): number {
  return Math.max(0, Math.round(fish)) * CENTS_PER_FISH;
}

/** Cents → fish, rounded up so a partial fish is never given away. */
export function centsToFish(cents: number): number {
  if (!Number.isFinite(cents) || cents <= 0) return 0;
  return Math.ceil(cents / CENTS_PER_FISH);
}

/** Whole euros → fish (€10 → 100 🐟). */
export function eurosToFish(eur: number): number {
  if (!Number.isFinite(eur) || eur <= 0) return 0;
  return Math.round(eur / EUR_PER_FISH);
}

/**
 * Fixed monthly price of one ACTIVE premium AI module, in fish.
 * Stored budgets live in cents, so 20 🐟 == 200 cents — the existing
 * `agent_goals.monthly_budget_cents` values map over without a migration.
 */
export const MODULE_MONTHLY_FISH = 20;

/** Default per-invocation price of a premium AI module run. */
export const MODULE_RUN_FISH = 1;

/**
 * Fixed price per action slug, in fish. `0` means free.
 *
 * PO pricing (2026-08): chat is the engagement hook and stays free;
 * heavy generative work (symbols, OCR) costs 1 🐟.
 */
export const FISH_PRICES: Record<string, number> = {
  // Free — engagement, rule-based, or safety-critical.
  bear_chat: 0,
  daily_retro: 0,
  medical_alerts: 0,
  routine_suggestions: 0,
  planning_autofill: 0,

  // Premium — heavy generative work.
  symbol_generation: 1,
  ocr_extract: 1,
  ocr_extraction: 1,
  /**
   * Producing every spoken line of ONE activity, once. Free: it costs us only
   * on first recording and hearing your own plan is participation, not a
   * premium generative extra. The cloned child voice stays priced.
   */
  voice_clip_pack: 0,
  /**
   * Premium: voicing every child sentence with the child's OWN cloned voice.
   * Consent, samples, cloning and the preview stay free — only this one
   * production run is charged, once per generated voice.
   */
  child_voice_clone_pack: 15,

  /** Activating a premium AI module for one month. */
  ai_module_month: MODULE_MONTHLY_FISH,
  memory_consolidation: MODULE_RUN_FISH,
};

/** Fixed fish price for an action/module slug. */
export function fixedFishFor(slug: string, fallback = MODULE_RUN_FISH): number {
  const price = FISH_PRICES[slug];
  if (price === undefined) return Math.max(0, Math.round(fallback));
  return Math.max(0, Math.round(price));
}

/** True when the action costs nothing and must bypass the wallet gate. */
export function isFreeAction(slug: string): boolean {
  return fixedFishFor(slug) === 0;
}

/** Canonical 🐟 label — never a Euro string. */
export function formatFish(fish: number, locale = "de-DE"): string {
  const n = Math.max(0, Math.round(fish));
  return `${n.toLocaleString(locale)} 🐟`;
}

/** Monthly module budget stored in cents, rendered as fish. */
export function budgetCentsToFish(cents: number): number {
  return centsToFish(cents);
}
