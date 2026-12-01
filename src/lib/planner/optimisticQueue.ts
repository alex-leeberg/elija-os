import type { PlannerQueueItem } from "@/types/elija";

export const OPTIMISTIC_QUEUE_TTL_MS = 12_000;

export type PendingQueueMutation = {
  kind: "complete" | "veto";
  itemId: string;
  expiresAt: number;
};

export type OptimisticMutationStamp = {
  dayId: string | null;
  revision: number;
};

/**
 * An optimistic snapshot may only be restored while the canonical day has not
 * moved on. A realtime response with a new day id or higher revision always
 * wins over an older local `prev` array.
 */
export function canRollbackOptimisticMutation(
  startedAt: OptimisticMutationStamp | null,
  current: OptimisticMutationStamp | null,
  isLatestMutation: boolean,
): boolean {
  if (!isLatestMutation) return false;
  if (!startedAt || !current) return startedAt === current;
  return startedAt.dayId === current.dayId && startedAt.revision === current.revision;
}

/** Parent routines complete as one episode: parent and every child stay
 * visibly completed while the server snapshot catches up. */
export function markRoutineCompleted(
  items: readonly PlannerQueueItem[],
  parentItemId: string,
  completedAt: string,
): { items: PlannerQueueItem[]; completedIds: string[] } {
  const completedIds: string[] = [];
  const next = items.map((item) => {
    if (item.id !== parentItemId && item.parentItemId !== parentItemId) return item;
    completedIds.push(item.id);
    return { ...item, status: "completed" as const, completedAt, updatedAt: completedAt };
  });
  return { items: next, completedIds };
}

export function markItemCompleted(
  items: readonly PlannerQueueItem[],
  itemId: string,
  completedAt: string,
): PlannerQueueItem[] {
  return items.map((item) =>
    item.id === itemId
      ? { ...item, status: "completed" as const, completedAt, updatedAt: completedAt }
      : item,
  );
}

export function reconcilePendingQueue(
  incoming: readonly PlannerQueueItem[],
  pending: readonly PendingQueueMutation[],
  now: number,
): { queue: PlannerQueueItem[]; pending: PendingQueueMutation[] } {
  const livePending = pending.filter((mutation) => mutation.expiresAt > now);
  const confirmedIds = new Set<string>();
  for (const mutation of livePending) {
    const row = incoming.find((item) => item.id === mutation.itemId);
    const confirmed =
      mutation.kind === "complete"
        ? !row || row.status === "completed" || Boolean(row.completedAt)
        : !row || Boolean(row.vetoedAt);
    if (confirmed) confirmedIds.add(mutation.itemId);
  }
  const unresolved = livePending.filter((mutation) => !confirmedIds.has(mutation.itemId));
  const hiddenIds = new Set(unresolved.map((mutation) => mutation.itemId));
  return {
    queue: incoming.filter((item) => !hiddenIds.has(item.id)),
    pending: unresolved,
  };
}