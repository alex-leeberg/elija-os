/**
 * loginReturnPath — where the OAuth broker should drop the visitor back.
 *
 * The sign-in overlay opens ON TOP of whatever screen the visitor was reading,
 * so a Google round trip must return to that same screen instead of the
 * `/login` page (which would silently swallow the context the overlay exists to
 * protect).
 *
 * Only same-origin, absolute paths are allowed: anything else (protocol,
 * protocol-relative `//host`, backslash tricks, empty input) falls back to the
 * bookmarkable `/login` door. No open redirects.
 */
export const LOGIN_RETURN_FALLBACK = "/login";

export function sanitizeLoginReturnPath(candidate: string | null | undefined): string {
  if (typeof candidate !== "string") return LOGIN_RETURN_FALLBACK;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/")) return LOGIN_RETURN_FALLBACK;
  // `//host` and `/\host` are browser-legal ways to leave the origin.
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return LOGIN_RETURN_FALLBACK;
  if (trimmed.includes("://")) return LOGIN_RETURN_FALLBACK;
  return trimmed;
}

/**
 * The path the broker may safely land on.
 *
 * A protected `/admin/*` screen cannot receive the callback directly: its auth
 * gate runs before the session is written and would bounce the visitor. Those
 * targets ride through the public `/login` door as `?next=`, which restores the
 * screen once the session exists. Public paths are returned to directly.
 */
export function oauthReturnTarget(returnPath: string): string {
  const safe = sanitizeLoginReturnPath(returnPath);
  if (safe === LOGIN_RETURN_FALLBACK) return LOGIN_RETURN_FALLBACK;
  if (safe.startsWith("/admin")) {
    return `${LOGIN_RETURN_FALLBACK}?next=${encodeURIComponent(safe)}`;
  }
  return safe;
}
