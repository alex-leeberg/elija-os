import {
  type PlannerQueueItem,
  type SafeSpaceFallback,
} from "@/types/elija";

export type PlannerState = {
  queue: PlannerQueueItem[];
  activeStartedAt: number;
  safeSpaceFallback: SafeSpaceFallback;
};

export type PlannerAction =
  | {
      type: "hydrate";
      queue: PlannerQueueItem[];
      safeSpaceFallback: SafeSpaceFallback;
      now: number;
      /**
       * V2 timer-continuity: caller passes the current `activeStartedAt`
       * and the current active item id BEFORE this hydrate runs. If the
       * new shaped queue still has the same active item id at the head,
       * we preserve `activeStartedAt` so the pie timer does not visually
       * reset when an unrelated field (e.g. `is_locked`) flips and a
       * remote/realtime hydrate fires.
       */
      previousStartedAt?: number;
      previousActiveItemId?: string;
    }
  | { type: "completeActive"; now: number }
  | { type: "replaceActive"; item: PlannerQueueItem; now: number }
  | { type: "restartQueue"; now: number };

export function createPlannerState(
  queue: PlannerQueueItem[],
  safeSpaceFallback: SafeSpaceFallback,
  now = Date.now(),
): PlannerState {
  return {
    queue: normalizeQueue(queue, safeSpaceFallback),
    activeStartedAt: now,
    safeSpaceFallback,
  };
}

export function plannerReducer(state: PlannerState, action: PlannerAction): PlannerState {
  if (action.type === "hydrate") {
    const next = createPlannerState(action.queue, action.safeSpaceFallback, action.now);
    // QUEUE-FIRST INVARIANT: preserve the running timer's start anchor
    // whenever the active item id is unchanged across the hydrate. This
    // keeps the Kid View pie smooth across local AND remote (Supabase
    // realtime) lock toggles or any mutation that re-shapes the queue
    // without changing what is currently active.
    if (
      action.previousActiveItemId &&
      typeof action.previousStartedAt === "number" &&
      getActiveItem(next)?.id === action.previousActiveItemId
    ) {
      next.activeStartedAt = action.previousStartedAt;
    }
    return next;
  }

  if (action.type === "restartQueue") {
    // Rewind the *current* queue to the beginning: keep the same items, just
    // reset their statuses and clear any completion bookkeeping. We deliberately
    // preserve item ids, conceptIds, labels, symbols, daySegments, and timing so
    // the device keeps the parent's plan intact.
    const now = action.now;
    const restoredItems = state.queue
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((item, index) => ({
        ...item,
        status: (index === 0 ? "active" : index === 1 ? "next" : "later") as PlannerQueueItem["status"],
        position: index,
        updatedAt: new Date(now).toISOString(),
      }));
    return {
      ...state,
      activeStartedAt: now,
      queue: normalizeQueue(restoredItems, state.safeSpaceFallback),
    };
  }

  if (action.type === "replaceActive") {
    const activeItem = getActiveItem(state);
    if (!activeItem) return state;
    const remaining = state.queue
      .filter((item) => item.id !== activeItem.id && item.status !== "completed")
      .sort((a, b) => a.position - b.position);
    return {
      ...state,
      activeStartedAt: action.now,
      queue: normalizeQueue([action.item, ...remaining], state.safeSpaceFallback),
    };
  }

  const activeItem = getActiveItem(state);
  if (!activeItem || isTimerLocked(state, action.now)) return state;

  const remaining = state.queue
    .filter((item) => item.id !== activeItem.id && item.status !== "completed")
    .sort((a, b) => a.position - b.position);
  const nextQueue = normalizeQueue(remaining, state.safeSpaceFallback);

  return {
    ...state,
    activeStartedAt: action.now,
    queue: nextQueue,
  };
}

export function getActiveItem(state: PlannerState) {
  return state.queue.find((item) => item.status === "active") ?? state.queue[0];
}

export function getQueuedItems(state: PlannerState) {
  return state.queue.filter(
    (item) => item.id !== getActiveItem(state)?.id && item.status !== "completed",
  );
}

export function getTimerProgress(state: PlannerState, now: number) {
  const activeItem = getActiveItem(state);
  const duration = activeItem?.minDurationSeconds ?? 0;
  if (duration <= 0) return 1;
  return Math.min(1, Math.max(0, (now - state.activeStartedAt) / (duration * 1000)));
}

export function isTimerLocked(state: PlannerState, now: number) {
  return getTimerProgress(state, now) < 1;
}

function normalizeQueue(
  queue: PlannerQueueItem[],
  safeSpaceFallback: SafeSpaceFallback,
): PlannerQueueItem[] {
  const available = queue
    .filter((item) => item.status !== "completed")
    .sort((a, b) => a.position - b.position);
  const source = available.length
    ? available
    : [
        {
          id: "fallback-safe-space-now",
          conceptId: safeSpaceFallback.id,
          label: safeSpaceFallback.label,
          symbol: safeSpaceFallback.glyph,
          status: "active" as const,
          position: 0,
          minDurationSeconds: undefined,
          updatedAt: safeSpaceFallback.updatedAt,
        },
      ];

  return source.map((item, index) => ({
    ...item,
    status: index === 0 ? "active" : index === 1 ? "next" : "later",
    position: index,
  }));
}
