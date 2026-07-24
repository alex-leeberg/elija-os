import { describe, expect, it } from "vitest";

import {
  decideEmbedAction,
  EPOCH_CURSOR,
  filterAfterCursor,
  pickNextBatch,
  type DeltaRow,
  type ExistingChunk,
} from "./deltaCursor";

const r = (id: string, iso: string): DeltaRow<null> => ({
  id,
  updatedAt: iso,
  payload: null,
});

describe("filterAfterCursor", () => {
  const rows = [
    r("a", "2026-06-01T10:00:00.000Z"),
    r("b", "2026-06-01T10:00:00.000Z"),
    r("c", "2026-06-02T10:00:00.000Z"),
    r("d", "2026-05-31T10:00:00.000Z"),
  ];

  it("returns every row sorted from the epoch cursor", () => {
    const out = filterAfterCursor(rows, EPOCH_CURSOR);
    expect(out.map((x) => x.id)).toEqual(["d", "a", "b", "c"]);
  });

  it("excludes rows on the cursor and breaks ties by id", () => {
    const out = filterAfterCursor(rows, {
      lastSyncedAt: "2026-06-01T10:00:00.000Z",
      lastSyncedId: "a",
    });
    expect(out.map((x) => x.id)).toEqual(["b", "c"]);
  });

  it("returns nothing when cursor is past the latest row", () => {
    const out = filterAfterCursor(rows, {
      lastSyncedAt: "2027-01-01T00:00:00.000Z",
      lastSyncedId: null,
    });
    expect(out).toEqual([]);
  });
});

describe("pickNextBatch", () => {
  const rows = [
    r("a", "2026-06-01T10:00:00.000Z"),
    r("b", "2026-06-02T10:00:00.000Z"),
    r("c", "2026-06-03T10:00:00.000Z"),
    r("d", "2026-06-04T10:00:00.000Z"),
  ];

  it("respects the LIMIT cap and reports the resumable cursor", () => {
    const { batch, nextCursor } = pickNextBatch(rows, EPOCH_CURSOR, 2);
    expect(batch.map((x) => x.id)).toEqual(["a", "b"]);
    expect(nextCursor).toEqual({
      lastSyncedAt: "2026-06-02T10:00:00.000Z",
      lastSyncedId: "b",
    });
  });

  it("resumes from the previous cursor without re-emitting rows", () => {
    const first = pickNextBatch(rows, EPOCH_CURSOR, 2);
    const second = pickNextBatch(rows, first.nextCursor, 2);
    expect(second.batch.map((x) => x.id)).toEqual(["c", "d"]);
    expect(second.nextCursor.lastSyncedId).toBe("d");
  });

  it("does not advance the cursor when there is nothing new", () => {
    const drained = pickNextBatch(rows, {
      lastSyncedAt: "2026-06-04T10:00:00.000Z",
      lastSyncedId: "d",
    }, 100);
    expect(drained.batch).toEqual([]);
    expect(drained.nextCursor.lastSyncedId).toBe("d");
  });

  it("treats cap <= 0 as a no-op (cursor unchanged)", () => {
    const { batch, nextCursor } = pickNextBatch(rows, EPOCH_CURSOR, 0);
    expect(batch).toEqual([]);
    expect(nextCursor).toBe(EPOCH_CURSOR);
  });
});

describe("decideEmbedAction", () => {
  const chunk = (id: string, h: string, deleted = false): ExistingChunk => ({
    id,
    contentHash: h,
    isDeleted: deleted,
  });

  it("skips when the hash is already embedded", () => {
    const decision = decideEmbedAction([chunk("x", "abc")], "abc");
    expect(decision).toEqual({ kind: "skip", reason: "duplicate-hash" });
  });

  it("embeds new when no live chunks exist for the source", () => {
    expect(decideEmbedAction([], "abc")).toEqual({ kind: "embed-new" });
  });

  it("ignores soft-deleted chunks when looking for duplicates", () => {
    const decision = decideEmbedAction(
      [chunk("x", "abc", true)],
      "abc",
    );
    expect(decision).toEqual({ kind: "embed-new" });
  });

  it("supersedes prior live chunks when the content hash changed", () => {
    const decision = decideEmbedAction(
      [chunk("x", "old"), chunk("y", "old2", true)],
      "new",
    );
    expect(decision).toEqual({ kind: "supersede", supersedeIds: ["x"] });
  });
});
