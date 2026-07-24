/**
 * Dev/preview-only time-warp helper.
 *
 * When running in a non-production build (Vite `import.meta.env.DEV` true),
 * this module lets QA/E2E warp the app's notion of "now" by appending
 * `?mockTime=HH:MM` to any URL — e.g.
 *
 *     /admin/live?mockTime=06:35
 *     /?mockTime=09:11
 *
 * The value is also persisted to `sessionStorage` under the key
 * `elija:mockTime` so navigation between routes keeps the warp active until
 * the tab is closed or the user visits `?mockTime=off`.
 *
 * In production builds (`import.meta.env.DEV === false`), `getMockNow()`
 * always returns `null` and Vite tree-shakes the whole branch out — no
 * production behavior change.
 */

import { isDevOrPreviewEnv } from "@/lib/devOrPreviewEnv";

const STORAGE_KEY = "elija:mockTime";

function parseHHMM(raw: string | null | undefined): { h: number; m: number } | null {
  if (!raw) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return { h, m };
}

/**
 * Returns the current mocked Date (today's calendar date, with the mocked
 * HH:MM in the local timezone), or `null` if no mock is active. Real
 * production hosts always return `null`.
 */
export function getMockNow(): Date | null {
  if (!isDevOrPreviewEnv()) return null;
  if (typeof window === "undefined") return null;

  // 1) URL search param wins and updates the persisted value.
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("mockTime");
    if (raw === "off" || raw === "0") {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } else if (raw) {
      const parsed = parseHHMM(raw);
      if (parsed) {
        window.sessionStorage.setItem(STORAGE_KEY, raw);
      }
    }
  } catch {
    /* no-op */
  }

  // 2) Fall back to whatever is persisted in sessionStorage.
  let stored: string | null = null;
  try {
    stored = window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    stored = null;
  }
  const parsed = parseHHMM(stored);
  if (!parsed) return null;

  const d = new Date();
  d.setHours(parsed.h, parsed.m, 0, 0);
  return d;
}

/** True if a mock time is currently active (dev only). */
export function isMockTimeActive(): boolean {
  return getMockNow() !== null;
}
