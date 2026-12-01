import type { PlannerQueueItem } from "@/types/elija";

/**
 * Open items for the Kid View. A routine that is finished (or vetoed) closes
 * its unfinished steps too — the parent Live view hides them under the done
 * routine, so the child must never fall back to one of them as "now".
 *
 * Needs the CLOSED rows in its input: the routine itself decides whether its
 * steps still count. Filtering completed rows first (as the server once did)
 * silently disables this rule — 2026-10-06 incident.
 */
export function filterOpenKidQueue(queue: PlannerQueueItem[]): PlannerQueueItem[] {
  const closed = new Set(
    queue.filter((item) => item.status === "completed" || item.vetoedAt).map((item) => item.id),
  );
  return queue.filter(
    (item) => !closed.has(item.id) && !(item.parentItemId && closed.has(item.parentItemId)),
  );
}

/**
 * The one server-side shaping of today's queue for Kid View, child device and
 * the Live pill: drop closed rows AND the open steps of closed routines, then
 * renumber in plan order.
 */
export function normalizeOpenQueue(items: PlannerQueueItem[]): PlannerQueueItem[] {
  const visible = filterOpenKidQueue(items).sort((a, b) => a.position - b.position);
  return visible.map((item, position) => ({
    ...item,
    position,
    status: position === 0 ? "active" : position === 1 ? "next" : "later",
  })) satisfies PlannerQueueItem[];
}
