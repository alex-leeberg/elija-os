/**
 * verifyFailure.ts — pure classification of an admin-verification failure.
 *
 * The bug this fixes: `AdminAuthGate` treated EVERY failure of
 * `verifyAdminAccessState` the same way and fell back to the signed-out gate.
 * When the server worker was saturated ("Too many dynamic workers", 502,
 * request timeout) a perfectly valid Google session was rendered as "logged
 * out" — an infinite login loop for real customers.
 *
 * A rejection is an ANSWER from the server ("this identity may not enter").
 * Everything else is transport noise and must be retried, never signed out.
 */

export type VerifyFailureKind = "rejected" | "transient";

/** Server answers that genuinely mean "this identity is not allowed in". */
const REJECTION_MARKERS = [
  "unauthorized-admin-email",
  "admin-auth-required",
  "invalid-claim",
  "jwt expired",
  "token is expired",
  "bad_jwt",
];

/** Transport/infra noise. Never a reason to drop a session. */
const TRANSIENT_MARKERS = [
  "too many dynamic workers",
  "failed to fetch",
  "networkerror",
  "network error",
  "load failed",
  "timeout",
  "timed out",
  "aborted",
  "502",
  "503",
  "504",
  "econnreset",
  "connection terminated",
  "internal server error",
  // Database saturation surfaces as PostgREST schema-cache / statement-timeout
  // noise. The session is fine; the backend is busy.
  "schema cache",
  "pgrst002",
  "statement timeout",
  "canceling statement",
  "too many connections",
  "context deadline exceeded",
];

export function classifyVerifyFailure(error: unknown): VerifyFailureKind {
  const message = (
    error instanceof Error ? error.message : typeof error === "string" ? error : String(error ?? "")
  ).toLowerCase();

  if (REJECTION_MARKERS.some((marker) => message.includes(marker))) return "rejected";
  if (TRANSIENT_MARKERS.some((marker) => message.includes(marker))) return "transient";
  // Unknown failures are treated as transient on purpose: keeping a valid
  // session alive one retry too long is harmless; signing a paying customer
  // out because a worker hiccuped is not.
  return "transient";
}

/** Exponential backoff (ms) for verification retries. */
export function verifyRetryDelayMs(attempt: number, baseMs = 600, maxMs = 6_000): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  return Math.min(maxMs, baseMs * 2 ** safeAttempt);
}

/**
 * True when the failure looks like the BACKEND is saturated rather than the
 * network being flaky. Drives honest copy ("backend is overloaded") instead of
 * a misleading "verification failed", and never a sign-out.
 */
const SATURATION_MARKERS = [
  "too many dynamic workers",
  "schema cache",
  "pgrst002",
  "statement timeout",
  "canceling statement",
  "too many connections",
  "context deadline exceeded",
  "502",
  "503",
  "504",
  "timeout",
  "timed out",
];

export function isBackendSaturationFailure(error: unknown): boolean {
  if (classifyVerifyFailure(error) === "rejected") return false;
  const message = (
    error instanceof Error ? error.message : typeof error === "string" ? error : String(error ?? "")
  ).toLowerCase();
  return SATURATION_MARKERS.some((marker) => message.includes(marker));
}
