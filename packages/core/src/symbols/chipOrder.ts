/**
 * Chip lane ordering.
 *
 * A phone shows four or five chips at a time. When a room or a category is
 * already chosen, it must be the first thing the parent sees — otherwise they
 * swipe blindly to find out what is set. But re-sorting WHILE tapping would
 * make chips jump under the finger, so the order is frozen per opening:
 * `pinSelectedFirst` runs once when the drawer mounts, never on toggle.
 */
export function pinSelectedFirst<T>(
  options: ReadonlyArray<T>,
  isSelected: (option: T) => boolean,
): T[] {
  const selected: T[] = [];
  const rest: T[] = [];
  for (const option of options) {
    if (isSelected(option)) selected.push(option);
    else rest.push(option);
  }
  return [...selected, ...rest];
}
