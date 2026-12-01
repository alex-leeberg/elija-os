/**
 * checkoutConfirmation — the gap between "Stripe sent the buyer back" and
 * "our webhook wrote setup_paid_at".
 *
 * The buyer can be faster than the webhook. Showing the parking spot ("the
 * purchase was not completed") in that window is the exact panic the guided
 * flow exists to prevent, so we wait, poll and only then fall back.
 */
export const CHECKOUT_POLL_MS = 2000;
export const CHECKOUT_CONFIRM_TIMEOUT_MS = 90_000;

export type CheckoutWait =
  /** Waiting for the payment webhook — show the calm "confirming" screen. */
  | "confirming"
  /** Nothing to wait for: render whatever the gate says. */
  | "settled"
  /** Waited long enough and still unpaid: parking spot with a support hint. */
  | "timeout";

export function resolveCheckoutWait(input: {
  paid: boolean;
  /** Did the buyer arrive from a successful Stripe checkout? */
  justCheckedOut: boolean;
  elapsedMs: number;
}): CheckoutWait {
  if (input.paid) return "settled";
  if (!input.justCheckedOut) return "settled";
  return input.elapsedMs >= CHECKOUT_CONFIRM_TIMEOUT_MS ? "timeout" : "confirming";
}

export function shouldPollCheckout(wait: CheckoutWait): boolean {
  return wait === "confirming";
}

/** `?checkout=success` is the only marker that means "came back from paying". */
export function isCheckoutSuccessMarker(value: unknown): boolean {
  return typeof value === "string" && value.toLowerCase() === "success";
}
