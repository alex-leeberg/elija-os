/**
 * appendPosition — how many rows does "append at the end of the day" mean?
 *
 * A routine contributes ONE visible row plus its children. Counting the flat
 * list (parents + children) produced an insert index far past the visible end
 * of the day; the server clamps it, but the number was simply wrong. The
 * insert index counts top-level rows only.
 */
export function topLevelCount(
  rows: ReadonlyArray<{ parentItemId?: string | null }>,
): number {
  return rows.reduce((n, row) => (row.parentItemId ? n : n + 1), 0);
}
