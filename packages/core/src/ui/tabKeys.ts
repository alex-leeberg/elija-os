/**
 * tabKeys — pure index math for an ARIA tablist.
 *
 * `role="tablist"` promises arrow-key movement, so the roving-tabindex logic
 * lives here (and is unit-tested) instead of being buried in the component.
 */

export type TabKey = "ArrowLeft" | "ArrowRight" | "Home" | "End";

/**
 * Next focused tab index for a key press, or `null` when the key is not a
 * tablist key. Arrow movement wraps around.
 */
export function nextTabIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  const index = Math.min(Math.max(current, 0), count - 1);
  switch (key) {
    case "ArrowRight":
      return (index + 1) % count;
    case "ArrowLeft":
      return (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}
