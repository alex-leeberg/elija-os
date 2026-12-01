/**
 * loginRedirect.ts — the pure decisions behind the `/login` front door.
 *
 * `/login` is the bookmarkable door for EXISTING customers, so it has to
 * answer three questions before painting anything:
 *
 *  1. Is somebody already signed in? → send them into the app, don't show a
 *     form they don't need.
 *  2. Is that "somebody" the public Demo Sandbox identity? The demo mints a
 *     real Supabase session, so a visitor clicking "Kunden-Login" inside the
 *     demo IS technically authenticated — we must sign the sandbox session
 *     out first, otherwise the door silently bounces back into the demo.
 *  3. Still resolving? → hold the splash instead of flashing a form.
 */
export type LoginFamilyState = "checking" | "ready" | "offline";

export type LoginDestination = "splash" | "form" | "redirect" | "signout-then-form";

export function resolveLoginDestination(input: {
  hasSession: boolean | null;
  isSandbox: boolean;
  familyState: LoginFamilyState;
  /**
   * True once the tenant read has been retried and still failed. Until then a
   * failed read is treated as "not answered yet" rather than "no account".
   */
  retriesExhausted?: boolean;
}): LoginDestination {
  // `null` = the session read has not answered yet.
  if (input.hasSession === null) return "splash";
  if (!input.hasSession) return "form";
  if (input.isSandbox) return "signout-then-form";
  switch (input.familyState) {
    case "ready":
      return "redirect";
    case "offline":
      // A held session plus a failed tenant read is almost always a transient
      // network/serverFn failure, NOT a missing account. Showing the sign-in
      // form to somebody who is already signed in reads as "login does
      // nothing", so we wait, then let them through — the destination route
      // owns the authoritative check.
      return input.retriesExhausted ? "redirect" : "splash";
    case "checking":
    default:
      return "splash";
  }
}

/** The signed-in home when no explicit destination was requested. */
export const LOGIN_DEFAULT_NEXT = "/admin/live";

/**
 * The overlay may open over a public demo screen, but a completed customer
 * sign-in always enters the private control centre. Protected deep links are
 * retained; public screens use the signed-in home.
 */
export function resolveOverlayLoginDestination(raw: string | null | undefined): string {
  return resolveLoginNext(raw);
}

/**
 * Sanitize a `?next=` destination. Only same-origin absolute paths inside the
 * parent control center are honoured — anything else (external URL, protocol
 * relative `//evil.com`, public marketing route) falls back to the default so
 * `/login` can never be used as an open redirect.
 */
export function resolveLoginNext(raw: string | null | undefined): string {
  if (typeof raw !== "string") return LOGIN_DEFAULT_NEXT;
  const value = raw.trim();
  if (!value.startsWith("/")) return LOGIN_DEFAULT_NEXT;
  // `//host` and `/\host` are browser-relative to another origin.
  if (value.startsWith("//") || value.startsWith("/\\")) return LOGIN_DEFAULT_NEXT;
  if (value.includes("://") || /[\s<>]/.test(value)) return LOGIN_DEFAULT_NEXT;
  const path = value.split(/[?#]/)[0] ?? "";
  if (path !== "/admin" && !path.startsWith("/admin/")) return LOGIN_DEFAULT_NEXT;
  return value;
}

/**
 * The OAuth return target for ANY sign-in door.
 *
 * The broker may come back via a full-page redirect, and on that first paint
 * the Supabase session is not written yet. Landing inside `/admin/*` therefore
 * hits the auth gate and bounces the user back to sign-in — the "Google does
 * nothing" report. So OAuth always returns to the PUBLIC `/login` door, which
 * waits for the session and then forwards to `next` itself.
 *
 * `search` (optional) carries the funnel params of the current URL so an
 * `?intent=signup` visit survives the round trip.
 */
export function loginOAuthReturnPath(
  next: string | null | undefined,
  search?: string | null | undefined,
): string {
  const raw = typeof search === "string" ? (search.startsWith("?") ? search.slice(1) : search) : "";
  const params = new URLSearchParams(raw);
  params.set("next", resolveLoginNext(next));
  return `/login?${params.toString()}`;
}
