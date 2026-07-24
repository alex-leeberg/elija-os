/**
 * Elija's "today" rolls over at 03:00 local time, not midnight,
 * because Elija is often awake past midnight. Anything between
 * 00:00–02:59 is still "yesterday" from a planner perspective.
 */
const ROLLOVER_HOUR = 3;

function shifted(now: Date): Date {
  const d = new Date(now);
  d.setHours(d.getHours() - ROLLOVER_HOUR);
  return d;
}

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** YYYY-MM-DD for "Elija today" (3 AM rollover, local tz). */
export function getElijaTodayIso(now: Date = new Date()): string {
  return toIso(shifted(now));
}

/** YYYY-MM-DD for the day before "Elija today". */
export function getElijaYesterdayIso(now: Date = new Date()): string {
  const d = shifted(now);
  d.setDate(d.getDate() - 1);
  return toIso(d);
}

/** Add n days to a YYYY-MM-DD string (calendar-day add, no DST math). */
export function addDaysIso(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
  dt.setDate(dt.getDate() + n);
  return toIso(dt);
}
