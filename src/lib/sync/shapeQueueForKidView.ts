/**
 * Phase 1 — Client-side routine shaping for the Kid View.
 *
 * The server always sends the raw, hierarchical `planned_day_items` rows
 * (routine parents + children). We flatten or bundle them here based on the
 * family setting `kid_view_routine_display`:
 *
 *   - 'unpack' (default): drop routine PARENTS, keep children, null their
 *     parentItemId so they render as plain activities. Position is
 *     re-densified.
 *
 *   - 'card': drop routine CHILDREN, keep parents, and attach the up-to-6
 *     children as `routineChildren` on the parent for the RoutineCard to
 *     render mini-thumbnails. Children inherit nothing; parent keeps its
 *     own routineColor.
 *
 * This is a pure function on purpose. IDB is never rewritten — the cache
 * stays a faithful mirror of the database; toggling the setting only
 * changes how we render.
 */
import type { PlannerQueueItem } from "@/types/elija";

export type KidViewRoutineDisplay = "unpack" | "card";

export type RoutineChildSummary = {
  conceptId: string;
  label: string;
  symbol: string;
};

export type ShapedPlannerQueueItem = PlannerQueueItem & {
  routineChildren?: RoutineChildSummary[];
};

const MAX_ROUTINE_THUMBNAILS = 6;

/**
 * Epic 2 — Kid View Invariant: per-concept admin tint MUST NOT leak.
 *
 * `conceptColor` is an Admin/Parent-only visual cue (Plan, Live, Mobile
 * Drawer header). We strip it on every item we emit so even if the server
 * snapshot ever ships it by accident, the Kid View renderer cannot render
 * it. The unit test `strips conceptColor` enforces this contract.
 */
function stripAdminOnlyFields<T extends ShapedPlannerQueueItem>(item: T): T {
  if (item.conceptColor == null) return item;
  return { ...item, conceptColor: null };
}

function reassignStatusByPosition(items: ShapedPlannerQueueItem[]): ShapedPlannerQueueItem[] {
  // Re-derive a dense position for every row. Status only changes for
  // non-completed rows: the first non-completed becomes 'active', the
  // second 'next', the rest 'later'. Completed rows keep status='completed'
  // but still occupy a position slot so order is preserved.
  let activeCounter = 0;
  let position = 0;
  return items.map((item) => {
    const stripped = stripAdminOnlyFields(item);
    if (stripped.status === "completed") {
      return { ...stripped, position: position++ };
    }
    const i = activeCounter++;
    const status: PlannerQueueItem["status"] =
      i === 0 ? "active" : i === 1 ? "next" : "later";
    return { ...stripped, position: position++, status };
  });
}

export function shapeQueueForKidView(
  items: PlannerQueueItem[],
  mode: KidViewRoutineDisplay,
): ShapedPlannerQueueItem[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  // Stable sort by position so the input order is deterministic regardless
  // of upstream caller. Items without a position fall to the back.
  const sorted = [...items].sort((a, b) => {
    const ap = a.position ?? Number.MAX_SAFE_INTEGER;
    const bp = b.position ?? Number.MAX_SAFE_INTEGER;
    return ap - bp;
  });

  if (mode === "unpack") {
    // V2 — Splice routine children into the parent's slot.
    //
    // Root cause: `dayPlanCore.server.ts` inserts all top-level parents first,
    // then appends every routine's children at the end of the same monotonic
    // position counter. Sorting by `position` therefore produces:
    //   [P1, P2, standaloneA, standaloneB, ..., C1a, C1b, C2a, C2b]
    // Stripping parents naively (the old behavior) leaves the children
    // stranded at the back of the queue — an early-morning routine's children
    // end up behind every later standalone, breaking the Kid View's Index 0.
    //
    // Fix: walk in position order; when we hit a routine PARENT, emit its
    // children (in their relative order) in place of the parent. Standalones
    // pass through. Children already emitted via their parent slot are
    // skipped on second encounter. Orphan children (parent missing from the
    // queue) fall back to today's standalone-keep behavior. Parents NEVER
    // appear in unpack mode — the Golden Rule.

    // Bug 3 V2 — parent → child lock inheritance. A locked routine parent
    // must propagate its lock to every spliced child.
    const parentLockedById = new Map<string, boolean>();
    const parentIds = new Set<string>();
    for (const it of sorted) {
      if (it.isRoutine && it.id) {
        parentIds.add(it.id);
        if (it.isLocked) parentLockedById.set(it.id, true);
      }
    }

    const childrenByParent = new Map<string, PlannerQueueItem[]>();
    for (const it of sorted) {
      if (it.isRoutine) continue;
      const pid = it.parentItemId;
      if (pid && parentIds.has(pid)) {
        const arr = childrenByParent.get(pid) ?? [];
        arr.push(it);
        childrenByParent.set(pid, arr);
      }
    }

    const emittedChildIds = new Set<string>();
    const out: ShapedPlannerQueueItem[] = [];
    for (const it of sorted) {
      if (it.isRoutine) {
        // Substitute parent slot with its ordered children. If the routine
        // has no live children left, emit nothing — the routine simply
        // disappears (Golden Rule).
        const kids = childrenByParent.get(it.id) ?? [];
        const inheritedLock = parentLockedById.get(it.id) === true;
        for (const c of kids) {
          emittedChildIds.add(c.id);
          out.push({
            ...c,
            isLocked: c.isLocked || inheritedLock ? true : c.isLocked,
            parentItemId: null,
          });
        }
        continue;
      }
      if (it.parentItemId) {
        if (emittedChildIds.has(it.id)) continue;
        if (parentIds.has(it.parentItemId)) continue; // safety, should not happen
        // Orphan child — keep as a standalone (preserve today's behavior).
        out.push({ ...it, parentItemId: null });
        continue;
      }
      out.push({ ...it, parentItemId: null });
    }
    return reassignStatusByPosition(out);
  }

  // mode === "card"
  const childrenByParent = new Map<string, RoutineChildSummary[]>();
  // Bug 2 — bubble any child lock up to the parent so the Kid View refuses
  // completion when the parent has locked even a single child of the routine.
  const lockedByParent = new Map<string, boolean>();
  for (const it of sorted) {
    const parentId = it.parentItemId ?? null;
    if (!parentId) continue;
    const arr = childrenByParent.get(parentId) ?? [];
    if (arr.length < MAX_ROUTINE_THUMBNAILS) {
      arr.push({
        conceptId: it.conceptId,
        label: it.label,
        symbol: it.symbol,
      });
    }
    childrenByParent.set(parentId, arr);
    if (it.isLocked) lockedByParent.set(parentId, true);
  }

  const parentsOnly = sorted
    .filter((it) => (it.parentItemId ?? null) === null)
    .map<ShapedPlannerQueueItem>((it) => {
      const childLocked = lockedByParent.get(it.id) === true;
      const withLock: ShapedPlannerQueueItem =
        childLocked && !it.isLocked ? { ...it, isLocked: true } : it;
      if (!withLock.isRoutine) return withLock;
      const children = childrenByParent.get(withLock.id);
      if (!children || children.length === 0) return withLock;
      return { ...withLock, routineChildren: children };
    });

  return reassignStatusByPosition(parentsOnly);
}
