/**
 * autoLogTiles — how many pictures the question shows, and which ones.
 *
 * The question after an activity and the talker's "Ich möchte essen" board must
 * offer the SAME pictures in the SAME order. That only holds when the family's
 * own curation (hide / order) is applied FIRST and the everyday short list is
 * cut afterwards — cutting first would drop a visible tile just because a
 * hidden one stood in front of it.
 *
 * Pure on purpose: no database, no React, so both sides can rely on it.
 */

/**
 * Every tile the family left visible is offered — no cap. Families steer the
 * list only by showing / hiding.
 */
export function visibleAutoLogTiles<T>(curated: readonly T[]): T[] {
  return [...curated];
}

/**
 * Parents' "Alle anzeigen": the visible tiles first, then the hidden ones,
 * marked, so a hidden food can still be logged. Never used for the child.
 */
export function withHiddenAutoLogTiles<T>(
  visible: readonly T[],
  hidden: readonly T[],
): Array<T & { hidden: boolean }> {
  return [
    ...visible.map((tile) => ({ ...tile, hidden: false })),
    ...hidden.map((tile) => ({ ...tile, hidden: true })),
  ];
}

/**
 * How big the pictures are drawn. "Etwas anderes" is an extra door, never a
 * reason to make four meals small and overwhelming — so it does not count.
 */
export function autoLogTileCount(optionCount: number): number {
  return Math.max(1, Math.trunc(Math.max(0, optionCount)));
}
