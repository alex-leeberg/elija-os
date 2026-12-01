import { addDaysToDayKey, elijaDayStartInstant } from "../planner/dayRollover";

/**
 * Start instant of an Elija day. A day a parent pulled forward ("Morgen laden")
 * starts at that moment instead of its regular rollover hour, so everything
 * said or logged in between belongs to the new day. The rollover hour itself
 * only lives in `ELIJA_DAY_ROLLOVER_HOUR`.
 */
export function elijaDayStartMs(dayKey: string, pulledForwardAt?: string | null): number {
  const regular = elijaDayStartInstant(dayKey).getTime();
  const pulled = pulledForwardAt ? Date.parse(pulledForwardAt) : NaN;
  // Only a pull made during the previous day counts (never a stale timestamp).
  // DST-safe: the previous day's real start, not a fixed 24 h.
  const previous = elijaDayStartInstant(addDaysToDayKey(dayKey, -1)).getTime();
  if (Number.isFinite(pulled) && pulled < regular && pulled >= previous) return pulled;
  return regular;
}

/** Exact UTC bounds of one Elija day (rollover to rollover, or pulled-forward start). */
export function dayLogWindow(
  dayKey: string,
  options?: { pulledForwardAt?: string | null },
): { since: string; until: string } {
  return {
    since: new Date(elijaDayStartMs(dayKey, options?.pulledForwardAt)).toISOString(),
    until: elijaDayStartInstant(addDaysToDayKey(dayKey, 1)).toISOString(),
  };
}
