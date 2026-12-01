/**
 * autolog/saveFailure — why an answer did not land, in two honest classes.
 *
 * A log answer can fail for exactly two reasons a family can act on:
 *   "auth"  — the sign-in on this device is no longer valid (the iPad case).
 *   "write" — the server refused the entry itself.
 *
 * Everything else counts as "write", because that is the class that says
 * "try again" instead of "sign in again". Pure on purpose: the drawer decides
 * which sentence to show, this decides which sentence applies.
 */

export type AutoLogFailureClass = "auth" | "write";

/** Markers the server (or Supabase) uses when a session is not usable. */
const AUTH_MARKERS = [
  "admin-auth-required",
  "not signed in",
  "no-session",
  "jwt expired",
  "invalid jwt",
  "token is expired",
  "refresh_token_not_found",
  "unauthorized",
  "401",
];

/** Turn any thrown thing into the one class the family sees. */
export function classifyAutoLogFailure(error: unknown): AutoLogFailureClass {
  const message = (
    error instanceof Error ? error.message : typeof error === "string" ? error : ""
  ).toLowerCase();
  if (!message) return "write";
  return AUTH_MARKERS.some((marker) => message.includes(marker)) ? "auth" : "write";
}

/**
 * True when the very same call is worth one silent retry with a fresh token.
 * Only the auth class is — a refused entry stays refused.
 */
export function shouldRetryAutoLogSave(error: unknown, attempt: number): boolean {
  return attempt === 0 && classifyAutoLogFailure(error) === "auth";
}
