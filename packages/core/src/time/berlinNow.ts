/**
 * Pure Berlin-time primitives extracted from Elija OS (Wave 1 of the
 * `@elija-os/core` kernel).
 *
 * The `now` provider is injectable so app code can plug in dev/preview
 * time-warp helpers (see `src/lib/time/berlinNow.ts` shim). Defaults to
 * `new Date()` — perfect for pure unit tests and future OSS consumers.
 */

export const FAMILY_TIMEZONE = "Europe/Berlin";
const BERLIN_TZ = FAMILY_TIMEZONE;

let nowProvider: () => Date = () => new Date();

/** Register a custom `now()` provider (used by the app shim for mockTime). */
export function setNowProvider(fn: () => Date): void {
  nowProvider = fn;
}

/** Current Date via the registered provider (or `new Date()` by default). */
export function now(): Date {
  return nowProvider();
}

/** "HH:MM" in Europe/Berlin for the supplied (or current) instant. */
export function berlinHHMM(at: Date = now()): string {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: BERLIN_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return fmt.format(at);
}

/** Wall-clock minutes-since-midnight in Europe/Berlin. */
export function berlinMinutesOfDay(at: Date = now()): number {
  const [hh, mm] = berlinHHMM(at).split(":").map((s) => parseInt(s, 10));
  return (hh || 0) * 60 + (mm || 0);
}

export const berlinMinutesSinceMidnight = berlinMinutesOfDay;

/** Berlin-local YYYY-MM-DD for the supplied (or current) instant. */
export function berlinDateISO(at: Date = now()): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: BERLIN_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(at);
}

export const berlinDayKey = berlinDateISO;

/**
 * THE day anchor for Elija OS: Berlin wall clock with a 03:00 rollover.
 *
 * Three definitions of "today" used to coexist (Berlin calendar date, a
 * browser-local 03:00 rollover, and a raw UTC slice). Between 00:00 and
 * 03:00 Berlin they disagreed, so the demo reset re-dated the curated day
 * while the live view still queried the previous date — the day looked
 * empty even though every row was there. Anything that asks "which day row
 * is today?" MUST use this function; `berlinDateISO` stays for time-series
 * bucketing, where calendar midnight is the right boundary.
 */
export const ELIJA_DAY_ROLLOVER_HOUR = 3;

export function elijaDayKey(at: Date = now()): string {
  // Shift the INSTANT back by the rollover, then read the Berlin date. DST
  // safe: the shift happens in absolute time, the read in Berlin time.
  const shifted = new Date(at.getTime() - ELIJA_DAY_ROLLOVER_HOUR * 3_600_000);
  return berlinDateISO(shifted);
}



/** Parse a "HH:MM" (or "HH:MM:SS") string into minutes since midnight. */
export function hhmmToMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return h * 60 + min;
}
