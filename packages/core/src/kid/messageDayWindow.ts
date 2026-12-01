/**
 * The time window one Elija day covers for the child's sentences.
 *
 * A day runs from 03:00 Berlin to 03:00 Berlin of the following day. The live
 * inbox only needs the lower edge (everything from the start of the displayed
 * day onwards); a finished day in the history is a closed record and needs both
 * edges, so a sentence of the next morning never leaks into yesterday.
 *
 * Pure + DST-safe (the boundary is computed from the Berlin offset of the day
 * itself, not from a fixed hour count).
 */
import { addDaysToDayKey, elijaDayStartInstant } from "../planner/dayRollover";
import { elijaDayStartMs } from "../dayFeed/dayWindow";

export type KidMessageDayWindow = {
  /** 03:00 Berlin of `dayKey` as an ISO instant. */
  since: string;
  /** 03:00 Berlin of the following day, or null for the open live inbox. */
  until: string | null;
};

export function kidMessageDayWindow(
  dayKey: string,
  options?: { history?: boolean; pulledForwardAt?: string | null },
): KidMessageDayWindow {
  // A pulled-forward live day starts at the pull, not at the rollover hour.
  const since = new Date(
    options?.history ? elijaDayStartInstant(dayKey).getTime() : elijaDayStartMs(dayKey, options?.pulledForwardAt),
  ).toISOString();
  if (!options?.history) return { since, until: null };
  return {
    since,
    until: elijaDayStartInstant(addDaysToDayKey(dayKey, 1)).toISOString(),
  };
}
