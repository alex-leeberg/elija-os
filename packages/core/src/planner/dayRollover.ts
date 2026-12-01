/**
 * dayRollover.ts — pure logic behind the "Tageswechsel" box in the live view.
 *
 * Elija's day flips at 03:00 Berlin time (see `elijaDayKey`). Parents used to
 * have no way to see WHEN that happens, and no way to pull tomorrow forward
 * when the evening is over. Everything here is pure so it can be unit-tested
 * without a clock, a database or React.
 */

import { ELIJA_DAY_ROLLOVER_HOUR, elijaDayKey } from "../time/berlinNow";

/** Earliest Berlin hour at which a parent may pull tomorrow forward. */
export const SKIP_DAY_UNLOCK_HOUR = 18;

/** Minutes-of-day after which the skip stays locked (02:50 Berlin). */
export const SKIP_DAY_CUTOFF_MINUTES = 2 * 60 + 50;


/** Add n days to a YYYY-MM-DD string (calendar add, no DST math needed). */
export function addDaysToDayKey(dayKey: string, n: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}

/**
 * Milliseconds until the next 03:00 Berlin rollover.
 *
 * Derived purely from `elijaDayKey`: the rollover happens when the day key
 * changes, so we probe forward in minute steps from the current instant. A
 * coarse hour scan followed by a minute scan keeps this cheap (<= 84 steps)
 * and inherently DST-safe — no offset arithmetic anywhere.
 */
export function msUntilNextRollover(at: Date): number {
  const key = elijaDayKey(at);
  const t = at.getTime();
  let hour = 0;
  while (hour < 25 && elijaDayKey(new Date(t + hour * 3_600_000)) === key) hour += 1;
  const coarse = t + hour * 3_600_000;
  let minute = 0;
  while (minute < 60 && elijaDayKey(new Date(coarse - (60 - minute) * 60_000)) === key) {
    minute += 1;
  }
  return coarse - (60 - minute) * 60_000 - t;
}

/**
 * The INSTANT an Elija day starts: 03:00 Berlin of `dayKey`.
 *
 * Derived from `elijaDayKey` instead of a hardcoded `+02:00` offset, so it is
 * correct in winter (CET) as well: we probe the two possible Berlin offsets and
 * keep the candidate that is the FIRST minute of that day key.
 */
export function elijaDayStartInstant(dayKey: string): Date {
  const base = Date.parse(`${dayKey}T${String(ELIJA_DAY_ROLLOVER_HOUR).padStart(2, "0")}:00:00Z`);
  let fallback = new Date(base - 2 * 3_600_000);
  for (const offsetHours of [2, 1]) {
    const candidate = new Date(base - offsetHours * 3_600_000);
    if (
      elijaDayKey(candidate) === dayKey &&
      elijaDayKey(new Date(candidate.getTime() - 60_000)) !== dayKey
    ) {
      return candidate;
    }
    if (elijaDayKey(candidate) === dayKey) fallback = candidate;
  }
  return fallback;
}

/** Split a duration into whole hours + minutes for display. */
export function splitDuration(ms: number): { hours: number; minutes: number } {
  const total = Math.max(0, Math.round(ms / 60_000));
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

export type SkipDecision =
  | { allowed: true }
  | { allowed: false; reason: "demo" | "no-plan" | "too-early" | "already-skipped" };

/**
 * May the parent load tomorrow's plan into the live view right now?
 *
 * - Demo tenants never may: their live day is a curated fixture.
 * - Nothing planned for tomorrow → nothing to pull forward.
 * - The window is 18:00 → 02:50 Berlin, i.e. it runs THROUGH midnight, because
 *   Elija's day only ends at 03:00. A pure "is it past 18:00?" check silently
 *   re-locked the button at midnight. The last ten minutes stay locked so the
 *   parent never jumps a second before the real rollover does it anyway.
 */
export function canSkipDay(input: {
  isDemo: boolean;
  tomorrowItemCount: number;
  berlinMinutes: number;
  overrideActive: boolean;
}): SkipDecision {
  if (input.isDemo) return { allowed: false, reason: "demo" };
  if (input.overrideActive) return { allowed: false, reason: "already-skipped" };
  if (input.tomorrowItemCount <= 0) return { allowed: false, reason: "no-plan" };
  const inWindow =
    input.berlinMinutes >= SKIP_DAY_UNLOCK_HOUR * 60 ||
    input.berlinMinutes < SKIP_DAY_CUTOFF_MINUTES;
  if (!inWindow) return { allowed: false, reason: "too-early" };
  return { allowed: true };
}


/**
 * Which plan_date should the live view show?
 *
 * The override is a pure display look-ahead: it expires by itself as soon as
 * the real rollover catches up, so no cleanup job is needed and no stored day
 * is ever re-dated.
 */
export function resolveLiveDayKey(input: {
  dayKey: string;
  overrideDate: string | null;
  isDemo: boolean;
}): { dayKey: string; overrideActive: boolean } {
  const { dayKey, overrideDate, isDemo } = input;
  if (isDemo || !overrideDate || overrideDate <= dayKey) {
    return { dayKey, overrideActive: false };
  }
  return { dayKey: overrideDate, overrideActive: true };
}

export { ELIJA_DAY_ROLLOVER_HOUR };
