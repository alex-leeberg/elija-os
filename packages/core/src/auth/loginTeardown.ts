/**
 * loginTeardown — WHEN the demo sandbox chrome may be torn down.
 *
 * The sign-in overlay used to clear demo mode the moment the visitor pressed
 * "Continue with Google". If they then cancelled at Google's consent screen,
 * they came back to a live sandbox session with the demo chrome already gone —
 * an app that looks paid but is still disposable.
 *
 * So teardown waits for proof that the visit is really ending: either a real
 * session exists, or a full-page redirect to the broker is actually under way.
 */
export type LoginTeardownSignal = {
  /** A full-page redirect to the identity broker has started. */
  redirected?: boolean;
  /** A real (non-sandbox) session now exists. */
  authenticated?: boolean;
};

export function shouldTearDownDemo({
  redirected = false,
  authenticated = false,
}: LoginTeardownSignal): boolean {
  return redirected || authenticated;
}
