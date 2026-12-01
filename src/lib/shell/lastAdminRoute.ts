/**
 * lastAdminRoute — "open where I left off".
 *
 * The installed app starts at `/`. For a signed-in family that entry now
 * forwards into the parent shell, and it should forward to the screen they
 * were last on (including "Kid View was open"), not always the same page.
 *
 * Storage is per-device (`localStorage`) and deliberately dumb: only paths
 * inside the parent control centre are remembered, so this can never become an
 * open redirect or send a family back to a public marketing page.
 */

const KEY = "elija.shell.last-admin-route";
const DEFAULT_ROUTE = "/admin/live";

/** Pure whitelist: same rules as the `/login?next=` sanitizer. */
export function sanitizeAdminRoute(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value.startsWith("/")) return null;
  if (value.startsWith("//") || value.startsWith("/\\")) return null;
  if (value.includes("://") || /[\s<>]/.test(value)) return null;
  const path = value.split(/[?#]/)[0] ?? "";
  if (path !== "/admin" && !path.startsWith("/admin/")) return null;
  return value;
}

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function rememberAdminRoute(raw: string | null | undefined): void {
  const safe = sanitizeAdminRoute(raw);
  if (!safe) return;
  try {
    storage()?.setItem(KEY, safe);
  } catch {
    /* private mode: just start at the default next time */
  }
}

/** The remembered screen, or the parent Live view. */
export function readAdminRoute(): string {
  const stored = storage()?.getItem(KEY);
  return sanitizeAdminRoute(stored) ?? DEFAULT_ROUTE;
}

export { DEFAULT_ROUTE as DEFAULT_ADMIN_ROUTE };
