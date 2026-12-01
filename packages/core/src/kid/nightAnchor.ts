/**
 * Which bedtime card carries the night banner in Parent Live: the open
 * bedtime card (where the night was started by tap), else the last bedtime
 * card of the day — so a bedtime card ticked off early never hides the banner.
 */
export function pickNightAnchor(
  rows: ReadonlyArray<{ id: string; isBedtime: boolean; closed: boolean }>,
): string | null {
  let last: string | null = null;
  let firstOpen: string | null = null;
  for (const r of rows) {
    if (!r.isBedtime) continue;
    last = r.id;
    if (!r.closed && firstOpen === null) firstOpen = r.id;
  }
  return firstOpen ?? last;
}
