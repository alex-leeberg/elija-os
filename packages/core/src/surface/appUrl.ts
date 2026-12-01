import { isOverridableHost, surfaceFromHost } from "./hostSurface";

/**
 * Canonical app-entry + return-URL resolution.
 *
 * The `app.elija.life` subdomain is part of the surface model but is NOT a
 * connected domain, so hardcoding it produces a DNS failure. Everything that
 * needs "where does the private app live" goes through here, and every
 * client-supplied `origin` used as a Stripe return URL is validated against
 * the allowlist below.
 */

/**
 * Canonical branded app origin. The app shell is served under `/admin` on
 * EVERY connected host (only `/` is surface-switched), so the funnel can and
 * must stay on the branded domain — dropping a paying visitor onto a
 * `*.lovable.app` URL mid-checkout is a conversion and trust killer.
 */
export const DEFAULT_APP_ORIGIN = "https://elija.life";


/** Hosts we are willing to redirect back to after an external checkout. */
const ALLOWED_HOSTS = new Set([
  "elija.life",
  "www.elija.life",
  "app.elija.life",
  "medo.elija.life",
  "elija.lifestyyle.com",
  "www.elija.lifestyyle.com",
  "elija.lovable.app",
  "localhost",
  "127.0.0.1",
]);

const ALLOWED_SUFFIXES = [".lovable.app", ".lovableproject.com"];

function parse(origin: string | null | undefined): URL | null {
  if (!origin) return null;
  try {
    return new URL(origin);
  } catch {
    return null;
  }
}

/** True when `origin` is a well-formed http(s) origin on an allowlisted host. */
export function isAllowedOrigin(origin: string | null | undefined): boolean {
  const url = parse(origin);
  if (!url) return false;
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const host = url.hostname.toLowerCase();
  if (ALLOWED_HOSTS.has(host)) return true;
  return ALLOWED_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

/**
 * Return a safe origin for external redirect URLs (Stripe success/cancel).
 * Falls back to the canonical app origin whenever the caller's origin is
 * missing, malformed, or not allowlisted — so a return URL can never point
 * at a host that does not resolve.
 */
export function safeReturnOrigin(
  origin: string | null | undefined,
  fallback: string = DEFAULT_APP_ORIGIN,
): string {
  const url = parse(origin);
  if (url && isAllowedOrigin(origin)) return url.origin;
  return fallback;
}

/**
 * Where the "open the app / sign up" CTA should point when rendered on the
 * public surface. Prefers the current origin when it can already serve the
 * app shell, otherwise the configured/canonical app origin.
 */
export function resolveAppUrl(input: {
  currentOrigin?: string | null;
  configuredOrigin?: string | null;
  path?: string;
}): string {
  const path = input.path ?? "/admin";
  const configured = parse(input.configuredOrigin ?? null);
  if (configured && isAllowedOrigin(input.configuredOrigin)) {
    return `${configured.origin}${path}`;
  }
  const current = parse(input.currentOrigin ?? null);
  if (current && isAllowedOrigin(input.currentOrigin)) {
    // Same-origin navigation: the app shell is served from every connected
    // host, so staying put is always reachable.
    return `${current.origin}${path}`;
  }
  return `${DEFAULT_APP_ORIGIN}${path}`;
}

/**
 * Where the PUBLIC demo's "Set up Elija OS" CTA must land.
 *
 * `resolveAppUrl` prefers the current origin, which is right for the private
 * app but wrong on `elija.life`: that host serves the public surface, so the
 * visitor would loop straight back into the demo. On a public host we always
 * jump to the canonical app origin instead. Overridable hosts (localhost,
 * previews) serve the real app shell under `/admin`, so staying put is fine.
 */
export function resolvePublicCtaUrl(input: {
  currentOrigin?: string | null;
  configuredOrigin?: string | null;
  path?: string;
}): string {
  const path = input.path ?? "/admin";
  const configured = parse(input.configuredOrigin ?? null);
  if (configured && isAllowedOrigin(input.configuredOrigin)) {
    return `${configured.origin}${path}`;
  }
  const current = parse(input.currentOrigin ?? null);
  if (
    current &&
    isAllowedOrigin(input.currentOrigin) &&
    (isOverridableHost(current.hostname) || surfaceFromHost(current.hostname) !== "public")
  ) {
    return `${current.origin}${path}`;
  }
  return `${DEFAULT_APP_ORIGIN}${path}`;
}
