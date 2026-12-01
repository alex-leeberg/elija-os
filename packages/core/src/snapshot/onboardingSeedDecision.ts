/**
 * onboardingSeedDecision — pure rule deciding whether a paying customer's
 * fresh tenant should be seeded from the Onboarding Template.
 *
 * Kept pure so the (money-adjacent, once-only) rule is unit-tested without a
 * database: the Stripe webhook is retried by Stripe, so "seed exactly once"
 * must be a decision we can reason about in isolation.
 */

export type OnboardingSeedInput = {
  /** Family the checkout belongs to. */
  targetFamilyId: string | null | undefined;
  /** The curated template tenant id. */
  templateFamilyId: string;
  /** Set once the family has already been seeded. */
  alreadySeededAt: string | null | undefined;
  /** True when the checkout included the one-time setup fee (a NEW customer). */
  isNewCustomerCheckout: boolean;
};

export type OnboardingSeedDecision =
  | { seed: true }
  | { seed: false; reason: "no-family" | "is-template" | "already-seeded" | "not-new-customer" };

export function decideOnboardingSeed(input: OnboardingSeedInput): OnboardingSeedDecision {
  if (!input.targetFamilyId) return { seed: false, reason: "no-family" };
  if (input.targetFamilyId === input.templateFamilyId) return { seed: false, reason: "is-template" };
  if (input.alreadySeededAt) return { seed: false, reason: "already-seeded" };
  if (!input.isNewCustomerCheckout) return { seed: false, reason: "not-new-customer" };
  return { seed: true };
}
