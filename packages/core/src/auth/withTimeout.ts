/**
 * withTimeout.ts — a promise that ALWAYS settles.
 *
 * The production outage this fixes: when the app workers/DB were saturated,
 * `verifyAdminAccessState` (and the demo-session mint) never resolved AND
 * never rejected. The auth gate therefore sat on "Zugang wird geprüft…"
 * forever and the public root domain rendered an eternal splash.
 *
 * A hung request is indistinguishable from a slow one, so we cap it: after
 * `ms` we reject with a message that `classifyVerifyFailure` treats as
 * transient, which routes into the existing retry/backoff path instead of
 * an infinite spinner.
 */
export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`request timed out after ${ms}ms`);
    this.name = "TimeoutError";
  }
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError(ms)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * True when the current URL still carries an in-flight OAuth response
 * (`#access_token=…` implicit hash, or `?code=…` PKCE). During that window
 * `supabase.auth.getSession()` legitimately returns null while the client
 * exchanges the code — declaring "signed out" there is what produced the
 * Google redirect loop.
 */
export function hasPendingOAuthRedirect(href: string | null | undefined): boolean {
  if (!href) return false;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return false;
  }
  const hash = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
  const hashParams = new URLSearchParams(hash);
  if (hashParams.get("access_token") || hashParams.get("refresh_token")) return true;
  if (hashParams.get("error") || hashParams.get("error_description")) return true;
  if (url.searchParams.get("code")) return true;
  return false;
}
