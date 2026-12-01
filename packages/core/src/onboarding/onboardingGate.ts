/**
 * onboardingGate — the single decision "what does this signed-in account see?".
 *
 * Three worlds, no fourth:
 *  - `guided` — paid and setup unfinished: the non-dismissable /welcome flow.
 *  - `parked` — an account exists but the purchase never completed. This is the
 *    parking spot: resume checkout or go back to the demo. Closable.
 *  - `free`   — paid and finished (or a demo sandbox tenant): the app.
 *
 * Demo sandbox tenants are explicitly excluded: the public demo must never be
 * pushed into a purchase-setup flow.
 */
export type OnboardingGateMode = "guided" | "parked" | "free";

export type OnboardingGateInput = {
  /** Setup fee paid (billing_customers.setup_paid_at present). */
  paid: boolean;
  /** Guided setup already finished. */
  onboardingComplete: boolean;
  /** Public demo sandbox tenant — never gated. */
  isDemoTenant?: boolean;
  /** Founder / staff tooling account — never gated out of the admin shell. */
  isFounder?: boolean;
};

export function resolveOnboardingGate(input: OnboardingGateInput): OnboardingGateMode {
  if (input.isDemoTenant || input.isFounder) return "free";
  if (!input.paid) return "parked";
  return input.onboardingComplete ? "free" : "guided";
}

/** Should a request for `pathname` be redirected into the guided flow? */
export function shouldRedirectToWelcome(
  mode: OnboardingGateMode,
  pathname: string,
): boolean {
  if (mode === "free") return false;
  return !pathname.replace(/\/+$/, "").toLowerCase().startsWith("/welcome");
}
