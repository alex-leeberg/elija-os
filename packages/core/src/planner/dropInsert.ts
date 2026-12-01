/**
 * dropInsert — where does a dragged toolbox card land?
 *
 * Adding an activity used to run on the browser's own drag technique with hit
 * areas only on card halves, so the space BETWEEN two cards was usually no
 * target at all: the new row silently went to the end of the day. Moving an
 * existing row, in contrast, always knew its slot.
 *
 * This helper is the one source of truth for both: given the visible top-level
 * row ids, the row the pointer currently hovers and which half of it, it
 * returns the insert index plus the row the new item must follow.
 */
export type DropTarget = {
  /** Index in the visible row list where the new row appears. */
  insertAt: number;
  /** The row the new item is placed after (undefined = very top). */
  afterItemId: string | undefined;
};

export function dropTargetForEdge(
  rowIds: readonly string[],
  overId: string | null,
  edge: "before" | "after",
): DropTarget {
  if (!overId) {
    return { insertAt: rowIds.length, afterItemId: rowIds[rowIds.length - 1] };
  }
  const idx = rowIds.indexOf(overId);
  if (idx < 0) {
    return { insertAt: rowIds.length, afterItemId: rowIds[rowIds.length - 1] };
  }
  const insertAt = edge === "after" ? idx + 1 : idx;
  const anchorIdx = insertAt - 1;
  return { insertAt, afterItemId: anchorIdx >= 0 ? rowIds[anchorIdx] : undefined };
}

/**
 * Which half of the hovered row is the pointer on? Compared against the
 * dragged card's own vertical centre so the answer stays stable while the
 * finger moves, instead of flickering at the exact border.
 */
export function edgeFromRects(
  activeCenterY: number,
  over: { top: number; height: number },
): "before" | "after" {
  return activeCenterY < over.top + over.height / 2 ? "before" : "after";
}

/**
 * A routine block is ONE visible row. Its children live in the routine drawer,
 * so the day list must not offer them as drop slots: hovering a child resolves
 * to the routine itself and the new card lands before or after the whole
 * block. `insertAt` is a TOP-LEVEL index (see `topLevelCount`), which is
 * exactly what the day timeline's add-at-index mutation expects.
 */
export type DropRow = { id: string; parentItemId?: string | null };

export function topLevelRowIds(rows: readonly DropRow[]): string[] {
  return rows.filter((row) => !row.parentItemId).map((row) => row.id);
}

export function resolveDropRowId(rows: readonly DropRow[], rowId: string): string {
  const row = rows.find((r) => r.id === rowId);
  return row?.parentItemId ?? rowId;
}
