/**
 * thumbCapacity — how many activity pictures actually fit inside an energy
 * term pill.
 *
 * The old row was hard-capped at three regardless of screen width, so an iPad
 * or desktop pill showed a fraction of what it had room for. This is the pure
 * measurement rule: reserve the space the value pill (sign + number + unit)
 * needs, then divide what is left by one thumbnail plus its gap.
 *
 * Never returns more than `total`, never less than 0, and never pretends there
 * is room for a picture that would be cut in half.
 */
export function thumbCapacity(input: {
  /** Measured inner width of the pill in px. */
  width: number;
  /** Measured width of the value pill (sign + number + %) in px. */
  reserved: number;
  /** How many entries there are in total. */
  total: number;
  /** Thumbnail edge length in px. */
  thumb?: number;
  /** Gap between thumbnails in px. */
  gap?: number;
}): number {
  const { width, reserved, total, thumb = 32, gap = 4 } = input;
  if (!Number.isFinite(width) || !Number.isFinite(reserved) || total <= 0) return 0;
  const available = width - reserved - gap;
  if (available < thumb) return 0;
  const fits = Math.floor((available + gap) / (thumb + gap));
  return Math.max(0, Math.min(total, fits));
}
