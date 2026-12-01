/**
 * Pure helper — produces a structural signature for a shaped planner queue.
 *
 * Used by the Kid View route to dedupe identical cloud snapshots and avoid
 * remounting the AnimatePresence active card on every 10s poll tick.
 *
 * IMPORTANT: every field that drives visible UI (badges, overlays, ordering,
 * routine rendering) MUST be part of the signature. Phase 2 bug 3 was caused
 * by `isLocked` flips being silently swallowed because the signature only
 * tracked id/position/status/conceptId/duration/label.
 */
import type { PlannerQueueItem } from "@/types/elija";

export function plannerQueueSignature(queue: PlannerQueueItem[]): string {
  return queue
    .map((item) => {
      const locked = item.isLocked ? "L" : "u";
      const routine = item.isRoutine ? "R" : "i";
      const parent = item.parentItemId ?? "";
      const color = item.routineColor ?? "";
      const childCount = (item as { routineChildren?: unknown[] }).routineChildren?.length ?? 0;
      return [
        item.id,
        item.position,
        item.status,
        item.conceptId,
        item.minDurationSeconds ?? "",
        item.label,
        locked,
        routine,
        parent,
        color,
        childCount,
        item.childChoiceMode ?? "flexible",
      ].join("|");
    })
    .join("\n");
}
