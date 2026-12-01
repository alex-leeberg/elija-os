/**
 * framedOAuth.ts — should we even ATTEMPT a provider OAuth round trip here?
 *
 * Google refuses to render its consent screen inside an iframe (clickjacking
 * protection), so inside the Lovable editor preview the broker promise simply
 * never resolves. The user sees "Opening Google…" until our 20s timeout fires.
 * That is a terrible way to learn "not supported here", so we fast-fail before
 * touching the broker at all.
 *
 * Scope is deliberately narrow: only framed AND a non-production host. A real
 * customer domain is never blocked pre-emptively — if someone legitimately
 * embeds the app there, we let the provider decide.
 */
import { isOverridableHost } from "./hostSurface";

/**
 * True when this window is not the top-level window. A cross-origin parent
 * makes `win.top` access throw, which itself proves we are framed.
 */
export function isFramedContext(win: unknown): boolean {
  if (!win || typeof win !== "object") return false;
  try {
    const w = win as { self?: unknown; top?: unknown };
    return w.self !== w.top;
  } catch {
    return true;
  }
}

/** Block the provider popup/redirect only in framed dev/preview contexts. */
export function shouldBlockFramedOAuth(input: {
  framed: boolean;
  host: string | null | undefined;
}): boolean {
  return input.framed && isOverridableHost(input.host);
}
