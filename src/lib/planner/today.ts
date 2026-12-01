/**
 * Elija's "today" rolls over at 03:00 BERLIN time, not midnight, because
 * Elija is often awake past midnight. Anything between 00:00–02:59 Berlin is
 * still "yesterday" from a planner perspective.
 *
 * The single source of truth is `elijaDayKey` in the kernel. This module used
 * to compute the shift with the *device's* local clock, so a visitor outside
 * Berlin (and every reader between 00:00 and 03:00) asked the database for a
 * different day than the demo reset wrote — the curated day looked empty
 * although every row was there.
 */
import { elijaDayKey } from "@elija-os/core/time/berlinNow";

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** YYYY-MM-DD for "Elija today" (03:00 Berlin rollover). */
export function getElijaTodayIso(now?: Date): string {
  return now ? elijaDayKey(now) : elijaDayKey();
}

/** YYYY-MM-DD for the day before "Elija today". */
export function getElijaYesterdayIso(now?: Date): string {
  return addDaysIso(getElijaTodayIso(now), -1);
}


/** Add n days to a YYYY-MM-DD string (calendar-day add, no DST math). */
export function addDaysIso(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
  dt.setDate(dt.getDate() + n);
  return toIso(dt);
}
