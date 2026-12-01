import { supabase } from "@/integrations/supabase/client";

/**
 * Single-flight admin access-token resolver.
 *
 * Multiple effects + click handlers historically each called
 * `supabase.auth.refreshSession()` concurrently. Supabase invalidates the old
 * refresh token the moment the new one is issued, so the second concurrent
 * refresh fails with `refresh_token_not_found` and the user is signed out
 * (Google OAuth shows a hard logout). It also produced the silent
 * empty-error-object class of RLS failures: the server function would receive
 * a token whose `sub` no longer matched the row's `auth.uid()`, and PostgREST
 * returned {code:"", message:"", details:""} instead of a real 401.
 *
 * This module collapses all callers onto a single in-flight refresh and a
 * single cached token. Any caller within the same tick gets the same Promise.
 */

let inFlight: Promise<string | null> | null = null;
let cachedToken: string | null = null;
let cachedExpiresAt = 0; // epoch ms

const STALE_WINDOW_MS = 60_000; // refresh if within 1 minute of expiry

function isStale(expiresAt: number): boolean {
  if (!expiresAt) return true;
  return expiresAt - Date.now() < STALE_WINDOW_MS;
}

async function resolveToken(forceRefresh: boolean): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) {
    cachedToken = null;
    cachedExpiresAt = 0;
    return null;
  }
  const expiresAt = session.expires_at ? session.expires_at * 1000 : 0;
  if (!forceRefresh && !isStale(expiresAt)) {
    cachedToken = session.access_token ?? null;
    cachedExpiresAt = expiresAt;
    return cachedToken;
  }
  const { data: refreshed, error } = await supabase.auth.refreshSession();
  if (error || !refreshed.session) {
    // Don't sign the user out here — let the caller decide. A still-valid
    // token may be reused for the next call (visibility refresh etc.).
    // But an ALREADY EXPIRED token is worthless: sending it makes the server
    // throw `admin-auth-required`, which surfaces as a blank screen. Report
    // "no session" instead so callers render their signed-out path.
    const expired = !expiresAt || expiresAt <= Date.now();
    cachedToken = expired ? null : session.access_token ?? null;
    cachedExpiresAt = expired ? 0 : expiresAt;
    return cachedToken;
  }

  cachedToken = refreshed.session.access_token ?? null;
  cachedExpiresAt = refreshed.session.expires_at ? refreshed.session.expires_at * 1000 : 0;
  return cachedToken;
}

export async function getFreshAccessToken(
  options: { forceRefresh?: boolean } = {},
): Promise<string | null> {
  const force = Boolean(options.forceRefresh);
  // If a refresh is already in flight, every caller awaits the same Promise.
  // This is the entire point of the module — concurrent refreshes are what
  // killed the OAuth session in production.
  if (inFlight) return inFlight;
  // Fast path: cached token is fresh and caller doesn't demand a refresh.
  if (!force && cachedToken && !isStale(cachedExpiresAt)) {
    return cachedToken;
  }
  inFlight = resolveToken(force).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/** For callers that want to invalidate the cache after sign-out. */
export function clearAccessTokenCache(): void {
  cachedToken = null;
  cachedExpiresAt = 0;
  inFlight = null;
}

// Keep cache in sync with auth state changes triggered elsewhere
// (sign-in, sign-out, manual refresh in another tab via storage event).
if (typeof window !== "undefined") {
  supabase.auth.onAuthStateChange((_event, session) => {
    cachedToken = session?.access_token ?? null;
    cachedExpiresAt = session?.expires_at ? session.expires_at * 1000 : 0;
  });
}
