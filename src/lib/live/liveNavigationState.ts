import type { PlannerQueueItem } from "@/types/elija";

export type LiveNavigationAction =
  | "completed"
  | "removed"
  | "paused"
  | "continued"
  | "changed";

export function resolveLiveNavigationItem(
  queue: readonly PlannerQueueItem[] | null,
): PlannerQueueItem | null {
  if (!queue?.length) return null;
  // Same rule as the parent Live "Jetzt" box: only top-level rows in plan
  // order. Routine children must never compete with the main line, otherwise
  // a later routine's first child (sub-position 0) wins over the real Now.
  const isOpen = (item: PlannerQueueItem) =>
    item.status !== "completed" && !item.completedAt && !item.vetoedAt;
  const topLevel = queue
    .filter((item) => !item.parentItemId)
    .sort((a, b) => a.position - b.position);
  const active = topLevel.find((item) => item.status === "active" && isOpen(item))
    ?? topLevel.find(isOpen)
    ?? null;
  if (!active?.isRoutine) return active;

  return [...queue]
    .filter(
      (item) =>
        item.parentItemId === active.id
        && !item.completedAt
        && !item.vetoedAt,
    )
    .sort((a, b) => a.position - b.position)[0]
    ?? active;
}

export function mapLiveEventToNavigationAction(eventType: string): LiveNavigationAction | null {
  const normalized = eventType.toLowerCase();
  if (normalized === "child_pause") return "paused";
  if (normalized === "child_continue" || normalized === "activity_started") return "continued";
  if (normalized.includes("complet")) return "completed";
  if (normalized.includes("remov") || normalized.includes("delet")) return "removed";
  return null;
}