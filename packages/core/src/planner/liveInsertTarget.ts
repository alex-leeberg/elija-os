export type LiveInsertRow = {
  id: string;
  parentItemId?: string | null;
  status?: string;
  vetoedAt?: string | null;
};

export type LiveInsertTarget = {
  afterItemId: string;
  beforeItemId: string | null;
};

/** Stable target immediately after the active (or first open) top-level row. */
export function createLiveInsertTarget(rows: ReadonlyArray<LiveInsertRow>): LiveInsertTarget | null {
  const top = rows.filter((row) => !row.parentItemId);
  const after = top.find((row) => row.status === "active") ??
    top.find((row) => row.status !== "completed" && !row.vetoedAt);
  if (!after) return null;
  const index = top.findIndex((row) => row.id === after.id);
  return { afterItemId: after.id, beforeItemId: top[index + 1]?.id ?? null };
}

/** Build a target from the row the person explicitly chose, regardless of stale active flags. */
export function createLiveInsertTargetAfter(
  rows: ReadonlyArray<LiveInsertRow>,
  afterItemId: string,
): LiveInsertTarget | null {
  const top = rows.filter((row) => !row.parentItemId);
  const index = top.findIndex((row) => row.id === afterItemId);
  if (index < 0) return null;
  return { afterItemId, beforeItemId: top[index + 1]?.id ?? null };
}

/** Re-resolve just before writing, surviving inserts and reorders around the slot. */
export function resolveLiveInsertIndex(
  rows: ReadonlyArray<LiveInsertRow>,
  target: LiveInsertTarget,
): number {
  const top = rows.filter((row) => !row.parentItemId);
  const afterIndex = top.findIndex((row) => row.id === target.afterItemId);
  if (afterIndex >= 0) return afterIndex + 1;
  if (target.beforeItemId === null) return top.length;
  const beforeIndex = top.findIndex((row) => row.id === target.beforeItemId);
  return beforeIndex >= 0 ? beforeIndex : top.length;
}
/**
 * Successive inserts land in click order before the originally next row: the
 * write anchors on `beforeItemId` whenever one exists, so a not-yet-synced
 * previous insert can never reorder the batch.
 */
export function liveInsertWriteTarget(target: LiveInsertTarget): LiveInsertTarget {
  return { afterItemId: "", beforeItemId: target.beforeItemId };
}

/** After rows change, the insert row follows the row right before `beforeItemId`. */
export function advanceLiveInsertTarget(
  rows: ReadonlyArray<LiveInsertRow>,
  target: LiveInsertTarget,
): LiveInsertTarget {
  const top = rows.filter((row) => !row.parentItemId);
  const beforeIndex = target.beforeItemId ? top.findIndex((row) => row.id === target.beforeItemId) : -1;
  const afterItemId = target.beforeItemId === null
    ? (top[top.length - 1]?.id ?? target.afterItemId)
    : beforeIndex > 0
      ? top[beforeIndex - 1].id
      : target.afterItemId;
  return afterItemId === target.afterItemId ? target : { ...target, afterItemId };
}

/** The insert row never sits before Now: when Now moves on, the row follows it. */
export function clampInsertTargetToNow(
  rows: ReadonlyArray<LiveInsertRow>,
  target: LiveInsertTarget,
  nowItemId: string | null,
  nowIsBedtime = false,
): LiveInsertTarget {
  if (!nowItemId) return target;
  // "Before Now" is only allowed when Now is the waiting bedtime card.
  if (nowIsBedtime && target.beforeItemId === nowItemId) return target;
  const top = rows.filter((row) => !row.parentItemId);
  const nowIndex = top.findIndex((row) => row.id === nowItemId);
  const afterIndex = top.findIndex((row) => row.id === target.afterItemId);
  if (nowIndex < 0 || afterIndex < 0 || afterIndex >= nowIndex) return target;
  return createLiveInsertTargetAfter(rows, nowItemId) ?? target;
}

/**
 * Rapid inserts: every tap is queued and written strictly one after another,
 * so click order survives no matter how fast the parent taps. A failing job
 * never blocks or reorders the jobs behind it.
 */
export function createSerialInsertQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  return function enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = tail.then(job, job);
    tail = run.catch(() => undefined);
    return run;
  };
}

/** The magnet only follows scrolling the parent caused, and rests while writes are pending. */
export function shouldMagnetSnap(input: {
  userScrolled: boolean;
  pendingInserts: number;
  dragging: boolean;
  dialogOpen: boolean;
}): boolean {
  return input.userScrolled && input.pendingInserts === 0 && !input.dragging && !input.dialogOpen;
}

/**
 * Position for a new row placed DIRECTLY BEFORE `beforeItemId` among its
 * siblings, by stored position. Index-based placement drifted whenever the
 * client and server lists differed by one row (hidden/past rows), which
 * reversed a batch; anchoring on the id cannot drift. Returns null when the
 * row is unknown or there is no integer gap (caller falls back to the index).
 */
export function positionBeforeItem(
  siblings: ReadonlyArray<{ id: string; position: number }>,
  beforeItemId: string,
): number | null {
  const sorted = [...siblings].sort((a, b) => a.position - b.position);
  const idx = sorted.findIndex((s) => s.id === beforeItemId);
  if (idx < 0) return null;
  const after = sorted[idx]!.position;
  if (idx === 0) return after - 10;
  const before = sorted[idx - 1]!.position;
  return after - before > 1 ? Math.floor((before + after) / 2) : null;
}

/**
 * Insert after Now, except when Now IS the open bedtime card: then the new
 * activity goes before it, becomes the new Now, and bedtime keeps waiting at
 * the end of the day (night pause / child still awake).
 */
export function createNowInsertTarget(
  rows: ReadonlyArray<LiveInsertRow>,
  nowItemId: string,
  nowIsBedtime: boolean,
): LiveInsertTarget | null {
  if (nowIsBedtime) {
    const top = rows.filter((row) => !row.parentItemId);
    if (!top.some((row) => row.id === nowItemId)) return null;
    return { afterItemId: nowItemId, beforeItemId: nowItemId };
  }
  return createLiveInsertTargetAfter(rows, nowItemId);
}
