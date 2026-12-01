/**
 * Adult mode in the kid view — a caregiver keeps today's plan current right on
 * the child's screen without switching to the parent view.
 *
 * Pure rules only: how long to hold the bear, when the mode switches itself
 * off, and how a reorder inside the visible queue maps onto the whole day.
 */

/** Holding the bear logo this long turns adult mode on. */
export const ADULT_MODE_HOLD_MS = 2000;
/** Without any touch for this long, adult mode switches itself off. */
export const ADULT_MODE_IDLE_MS = 3 * 60 * 1000;

export function isAdultModeExpired(lastInteractionAt: number, nowMs: number): boolean {
  return nowMs - lastInteractionAt >= ADULT_MODE_IDLE_MS;
}

/**
 * Move `movedId` so it sits directly before `beforeId` (null = to the end of
 * the queue window, i.e. directly after `lastQueueId`). Every other id of the
 * day — past rows included — keeps its relative order, so the server's
 * positions for history never change.
 */
export function moveIdInDay(
  dayIds: readonly string[],
  movedId: string,
  beforeId: string | null,
  lastQueueId?: string | null,
): string[] {
  if (movedId === beforeId) return [...dayIds];
  const rest = dayIds.filter((id) => id !== movedId);
  if (rest.length === dayIds.length) return [...dayIds];
  if (beforeId) {
    const at = rest.indexOf(beforeId);
    if (at >= 0) {
      rest.splice(at, 0, movedId);
      return rest;
    }
  }
  const anchor = lastQueueId ? rest.indexOf(lastQueueId) : -1;
  if (anchor >= 0) rest.splice(anchor + 1, 0, movedId);
  else rest.push(movedId);
  return rest;
}

/** dnd id of the big Now picture in Pro mode (drag handle + drop target). */
export const ADULT_ACTIVE_DND_ID = "active";

/**
 * Pro mode drag across the Now picture and the queue. Works on the visible
 * order `[activeId, ...queueIds]`:
 *  - a queue card dropped on the Now picture becomes activity 1 (old Now = 2);
 *  - the Now picture dropped on a queue card lands before/after that card,
 *    so the first upcoming activity moves up to "now";
 *  - queue → queue keeps the familiar before/after rule.
 * Returns the moved id and the id it now sits before (null = end), or null
 * when nothing changes (dropped beside, on itself, or unknown ids).
 */
export function reorderWithActive(
  activeId: string | null,
  queueIds: readonly string[],
  dragId: string,
  overId: string | null,
  edge: "before" | "after",
): { movedId: string; beforeId: string | null; order: string[] } | null {
  if (!overId) return null;
  const order = activeId ? [activeId, ...queueIds] : [...queueIds];
  const dragKey = dragId === ADULT_ACTIVE_DND_ID ? activeId : dragId;
  if (!dragKey || !order.includes(dragKey)) return null;
  const overIsActive = overId === ADULT_ACTIVE_DND_ID || overId === activeId;
  const overKey = overIsActive ? activeId : overId;
  if (!overKey || overKey === dragKey || !order.includes(overKey)) return null;
  const rest = order.filter((id) => id !== dragKey);
  const at = rest.indexOf(overKey);
  const insertAt = overIsActive ? at : edge === "after" ? at + 1 : at;
  rest.splice(insertAt, 0, dragKey);
  if (rest.join("|") === order.join("|")) return null;
  const beforeId = rest[rest.indexOf(dragKey) + 1] ?? null;
  return { movedId: dragKey, beforeId, order: rest };
}

/**
 * Pro mode: a card is locked (no lift, lock icon) when it is done or vetoed,
 * or when its routine is. Mirrors the server's `moveWithRoutine` rejections so
 * nobody is surprised by an error after letting go.
 */
export function isAdultItemLocked(
  item: { completedAt?: string | null; childVetoedAt?: string | null; parentItemId?: string | null },
  closedParentIds: ReadonlySet<string>,
): boolean {
  if (item.completedAt || item.childVetoedAt) return true;
  return Boolean(item.parentItemId && closedParentIds.has(item.parentItemId));
}
