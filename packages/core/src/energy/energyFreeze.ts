/**
 * NEVER REWRITE THE PAST.
 *
 * A concept's energy value is a statement about "from now on". Rows that
 * already happened (finished or vetoed) inherit their value from the concept
 * unless they carry their own stamp — so before the concept default moves, the
 * value those rows were booked with must be stamped onto them.
 *
 * A concept without an explicit default books as neutral (0), so the very
 * first energy value a concept ever gets ALSO has to freeze the past: those
 * rows were booked as 0, not as the new value.
 */
export function frozenEnergyForPastRows(
  previous: number | null | undefined,
  next: number | null | undefined,
): number | null {
  const before = previous ?? null;
  const after = next ?? null;
  if (before === after) return null; // nothing moves → nothing to freeze
  return before ?? 0;
}
