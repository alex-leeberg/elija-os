/**
 * Pure logic for the Vector-DB Delta-Sync (memory_consolidation cron).
 *
 * No DB, no network, no embeddings — just the cursor-advance and
 * hash-skip decisions. Unit-tested with Vitest.
 *
 * @see src/server/memory.server.ts — buildMemoryDelta() wraps these.
 */

export type DeltaRow<TPayload = unknown> = {
  id: string;
  /** ISO timestamp used as the high-water mark column on the source table. */
  updatedAt: string;
  payload: TPayload;
};

export type DeltaCursor = {
  /** "epoch" for an unseeded cursor. */
  lastSyncedAt: string;
  /** Tiebreaker for rows sharing the same updatedAt. */
  lastSyncedId: string | null;
};

export const EPOCH_CURSOR: DeltaCursor = {
  lastSyncedAt: new Date(0).toISOString(),
  lastSyncedId: null,
};

/**
 * Stable ordering for the delta walker:
 *   ORDER BY updated_at ASC, id ASC
 * Rows ≤ cursor are filtered out.
 */
export function filterAfterCursor<T>(
  rows: ReadonlyArray<DeltaRow<T>>,
  cursor: DeltaCursor,
): DeltaRow<T>[] {
  const last = cursor.lastSyncedAt;
  const lastId = cursor.lastSyncedId;
  return rows
    .filter((r) => {
      if (r.updatedAt > last) return true;
      if (r.updatedAt < last) return false;
      // updatedAt === last — keep only ids strictly greater
      return lastId === null ? false : r.id > lastId;
    })
    .sort((a, b) => {
      if (a.updatedAt !== b.updatedAt) return a.updatedAt < b.updatedAt ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

/**
 * Picks the next ≤cap rows and returns the cursor we should commit IF every
 * row in the batch was processed. Callers MUST only persist `nextCursor` once
 * every row in `batch` has either been embedded or hash-skipped — never on
 * partial failure.
 */
export function pickNextBatch<T>(
  rows: ReadonlyArray<DeltaRow<T>>,
  cursor: DeltaCursor,
  cap: number,
): { batch: DeltaRow<T>[]; nextCursor: DeltaCursor } {
  if (cap <= 0) return { batch: [], nextCursor: cursor };
  const ordered = filterAfterCursor(rows, cursor);
  const batch = ordered.slice(0, cap);
  if (batch.length === 0) return { batch: [], nextCursor: cursor };
  const tail = batch[batch.length - 1];
  return {
    batch,
    nextCursor: { lastSyncedAt: tail.updatedAt, lastSyncedId: tail.id },
  };
}

/**
 * Decision for a single candidate row, given the chunks we already have for
 * the same (family, source_type, source_id) tuple.
 *
 *  - "skip":      identical hash already embedded → do nothing, no embed call.
 *  - "supersede": a prior chunk exists for this source_id but its hash differs
 *                 → soft-delete the prior chunks and embed the new content.
 *  - "embed-new": no prior chunk exists for this source_id → embed and insert.
 */
export type EmbedAction =
  | { kind: "skip"; reason: "duplicate-hash" }
  | { kind: "supersede"; supersedeIds: string[] }
  | { kind: "embed-new" };

export type ExistingChunk = {
  id: string;
  contentHash: string;
  isDeleted: boolean;
};

export function decideEmbedAction(
  existing: ReadonlyArray<ExistingChunk>,
  newHash: string,
): EmbedAction {
  const live = existing.filter((c) => !c.isDeleted);
  if (live.some((c) => c.contentHash === newHash)) {
    return { kind: "skip", reason: "duplicate-hash" };
  }
  if (live.length === 0) {
    return { kind: "embed-new" };
  }
  return { kind: "supersede", supersedeIds: live.map((c) => c.id) };
}
