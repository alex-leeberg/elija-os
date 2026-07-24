/**
 * Pure helper: is the given date a Saturday or Sunday?
 *
 * Accepts a `Date` or a `YYYY-MM-DD` string (interpreted at local noon to
 * sidestep DST edge cases). Returns `false` for invalid input.
 */
export function isWeekend(input: Date | string): boolean {
  const d = typeof input === "string" ? new Date(`${input}T12:00:00`) : input;
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return false;
  const dow = d.getDay();
  return dow === 0 || dow === 6;
}
