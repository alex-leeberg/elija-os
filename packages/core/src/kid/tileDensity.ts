/**
 * tileDensity.ts — how many tiles fit next to each other on the child's screen.
 *
 * The veto screen and the talker are the SAME surface for the child, so they
 * must never look different. Design rule (PO, 2026-11-10): large tap targets
 * beat "everything without scrolling":
 *   - phone + tablet portrait: always 2 per row,
 *   - tablet landscape + desktop (`lg`): always 4 per row,
 *   - never 5 or 6 columns by default — long lists scroll instead.
 *
 * The only exception is a category the parents switched to "small tiles"
 * (`compact = true`, e.g. the food area a child is used to scanning at once).
 * Only then the old count-based shrinking applies.
 *
 * Pure on purpose — the rule is tested, not eyeballed.
 */

export type KidTileDensity = "large" | "medium" | "compact";

/** Up to 8 places stay large, 9–16 shrink one step, more get compact. */
export function tileDensityFor(count: number, compact = false): KidTileDensity {
  if (!compact || count <= 8) return "large";
  if (count <= 16) return "medium";
  return "compact";
}

/** The default grid: 2 columns up to tablet portrait, 4 from landscape. */
export const DEFAULT_TILE_GRID = "grid-cols-2 lg:grid-cols-4";

/** Tailwind grid columns. Phones never exceed two columns. */
export function tileGridClass(count: number, compact = false): string {
  if (!compact) return DEFAULT_TILE_GRID;
  if (count === 5) return "grid-cols-2 sm:grid-cols-6";
  if (count === 3) return "grid-cols-2 sm:grid-cols-3";
  switch (tileDensityFor(count, true)) {
    case "large":
      return "grid-cols-2 sm:grid-cols-3 md:grid-cols-4";
    case "medium":
      return "grid-cols-2 sm:grid-cols-4 md:grid-cols-5";
    default:
      return "grid-cols-2 sm:grid-cols-5 md:grid-cols-6";
  }
}

/** Five compact choices form a balanced 3 + 2 arrangement from tablet width. */
export function tileGridItemClass(count: number, index: number, compact = false): string {
  if (!compact || count !== 5) return "";
  return index === 3 ? "sm:col-span-2 sm:col-start-2" : "sm:col-span-2";
}

/** The word under the picture: never smaller than comfortably readable. */
export function tileLabelClass(count: number, compact = false): string {
  switch (tileDensityFor(count, compact)) {
    case "large":
      return "text-xl sm:text-2xl";
    case "medium":
      return "text-lg sm:text-xl";
    default:
      return "text-base sm:text-lg";
  }
}

/** Spacing between tiles shrinks with the tiles, so the grid stays calm. */
export function tileGapClass(count: number, compact = false): string {
  return tileDensityFor(count, compact) === "large" ? "gap-4" : "gap-3";
}
