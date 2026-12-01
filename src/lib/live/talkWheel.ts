/**
 * Talk wheel geometry. With three or more entries the wheel is endless: the
 * list is rendered three times and the parent always scrolls in the middle
 * copy, so the last entries also appear above the first. One or two entries
 * never loop — a repeated sentence would look like a duplicate.
 */
export const TALK_WHEEL_LOOP_MIN = 3;

export function talkWheelLoops(count: number): boolean {
  return count >= TALK_WHEEL_LOOP_MIN;
}

/** Rendered slots: each points back to a logical entry index. */
export function talkWheelSlots(count: number): number[] {
  const base = Array.from({ length: count }, (_, i) => i);
  return talkWheelLoops(count) ? [...base, ...base, ...base] : base;
}

/** Slot that shows logical `index` in the middle copy. */
export function talkWheelHomeSlot(index: number, count: number): number {
  return talkWheelLoops(count) ? count + index : index;
}

/** Logical entry for a rendered slot. */
export function talkWheelLogical(slot: number, count: number): number {
  if (count <= 0) return 0;
  return ((slot % count) + count) % count;
}

/** When the parent drifts out of the middle copy, jump back invisibly. */
export function talkWheelRecenter(slot: number, count: number): number | null {
  if (!talkWheelLoops(count)) return null;
  if (slot < count || slot >= count * 2) return count + talkWheelLogical(slot, count);
  return null;
}

/**
 * What the parent wheel would send: slot 0 is the record bubble (needs a
 * recording), every later slot is a favourite that can go out right away.
 */
export function talkSendTarget(index: number, favoriteCount: number, hasClip: boolean): "clip" | "favorite" | null {
  if (index <= 0) return hasClip ? "clip" : null;
  return index <= favoriteCount ? "favorite" : null;
}
