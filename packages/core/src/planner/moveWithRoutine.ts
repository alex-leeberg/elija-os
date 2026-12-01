/**
 * One move rule for every planner drag (Kid View Pro mode + Parent Live).
 *
 * The day is seen as one flat sequence of leaves: plain items, and the steps
 * of each routine in place of their container. A drag moves one leaf to a
 * spot; the spot decides whether it belongs to a routine afterwards:
 *  - it keeps its own routine while a neighbour is still a sibling;
 *  - it joins another routine only when BOTH neighbours are its open steps;
 *  - otherwise it becomes a plain item (the routine shrinks).
 * Closed (completed/vetoed) routines and closed items never move or accept.
 */
export type MoveRow = {
  id: string;
  parentId: string | null;
  /** Routine container (may have zero steps). */
  isRoutine?: boolean;
  closed?: boolean;
};

export type MoveResult = {
  topLevel: string[];
  childrenByParent: Record<string, string[]>;
  newParentId: string | null;
  emptiedParentId: string | null;
};

export type MoveRejection = "not-found" | "closed" | "locked-routine" | "locked-past" | "noop";

/** `rows` must be in day order: top-level by position, steps by position. */
export function flattenDay(rows: readonly MoveRow[]): MoveRow[] {
  const steps = new Map<string, MoveRow[]>();
  for (const r of rows) {
    if (!r.parentId) continue;
    const list = steps.get(r.parentId) ?? [];
    list.push(r);
    steps.set(r.parentId, list);
  }
  const out: MoveRow[] = [];
  for (const r of rows) {
    if (r.parentId) continue;
    const kids = steps.get(r.id);
    if (r.isRoutine || kids) {
      if (kids?.length) out.push(...kids);
      else out.push({ ...r, parentId: null });
    } else out.push(r);
  }
  return out;
}

export function moveWithRoutine(
  rows: readonly MoveRow[],
  movedId: string,
  beforeId: string | null,
  /** Where a `null` beforeId lands: directly after this leaf (else end). */
  afterId: string | null = null,
): MoveResult | MoveRejection {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const moved = byId.get(movedId);
  if (!moved) return "not-found";
  if (moved.closed) return "closed";
  const isClosedParent = (pid: string | null) => Boolean(pid && byId.get(pid)?.closed);
  if (isClosedParent(moved.parentId)) return "locked-routine";
  // A routine container itself moves as a block of its steps — use its first step's spot.
  if (moved.isRoutine) return moveContainer(rows, moved, beforeId, afterId);

  const flat = flattenDay(rows);
  const rest = flat.filter((r) => r.id !== movedId);
  let at = beforeId ? rest.findIndex((r) => r.id === beforeId || r.parentId === beforeId) : -1;
  if (at < 0) {
    const a = afterId ? findLastIndex(rest, (r) => r.id === afterId || r.parentId === afterId) : -1;
    at = a >= 0 ? a + 1 : rest.length;
  }
  const prev = rest[at - 1] ?? null;
  const next = rest[at] ?? null;
  const own = moved.parentId;
  let parent: string | null = null;
  if (own && (prev?.parentId === own || next?.parentId === own)) parent = own;
  else if (prev?.parentId && prev.parentId === next?.parentId) {
    if (isClosedParent(prev.parentId)) return "locked-routine";
    parent = prev.parentId;
  }
  // Past stays put: nothing may land before the last closed (done/vetoed) leaf.
  const lastClosed = findLastIndex(rest, (r) => Boolean(r.closed || isClosedParent(r.parentId)));
  if (at <= lastClosed) return "locked-past";
  rest.splice(at, 0, { ...moved, parentId: parent });
  return rebuild(rows, rest, moved, parent, flat);
}

function moveContainer(
  rows: readonly MoveRow[],
  container: MoveRow,
  beforeId: string | null,
  afterId: string | null,
): MoveResult | MoveRejection {
  const top = rows.filter((r) => !r.parentId);
  const resolve = (id: string | null) => {
    if (!id) return null;
    const r = rows.find((x) => x.id === id);
    return r?.parentId ?? id;
  };
  const b = resolve(beforeId);
  const a = resolve(afterId);
  const rest = top.filter((r) => r.id !== container.id).map((r) => r.id);
  let at = b ? rest.indexOf(b) : -1;
  if (at < 0) at = a && rest.includes(a) ? rest.indexOf(a) + 1 : rest.length;
  rest.splice(at, 0, container.id);
  if (rest.join("|") === top.map((r) => r.id).join("|")) return "noop";
  const childrenByParent: Record<string, string[]> = {};
  for (const r of rows) if (r.parentId) (childrenByParent[r.parentId] ??= []).push(r.id);
  return { topLevel: rest, childrenByParent, newParentId: null, emptiedParentId: null };
}

function rebuild(
  rows: readonly MoveRow[],
  flat: MoveRow[],
  moved: MoveRow,
  parent: string | null,
  before: MoveRow[],
): MoveResult | MoveRejection {
  if (flat.map((r) => `${r.id}:${r.parentId}`).join("|") === before.map((r) => `${r.id}:${r.parentId}`).join("|")) {
    return "noop";
  }
  const topLevel: string[] = [];
  const childrenByParent: Record<string, string[]> = {};
  const seen = new Set<string>();
  for (const r of flat) {
    const key = r.parentId ?? r.id;
    if (r.parentId) (childrenByParent[r.parentId] ??= []).push(r.id);
    if (!seen.has(key)) {
      seen.add(key);
      topLevel.push(key);
    }
  }
  let emptiedParentId: string | null = null;
  if (moved.parentId && moved.parentId !== parent && !childrenByParent[moved.parentId]?.length) {
    emptiedParentId = moved.parentId;
    const i = topLevel.indexOf(moved.parentId);
    if (i >= 0) topLevel.splice(i, 1);
  }
  // Keep empty containers that were empty before (rare) in place.
  for (const r of rows) {
    if (!r.parentId && r.isRoutine && !seen.has(r.id) && r.id !== emptiedParentId) topLevel.push(r.id);
  }
  return { topLevel, childrenByParent, newParentId: parent, emptiedParentId };
}

function findLastIndex<T>(list: readonly T[], fn: (v: T) => boolean): number {
  for (let i = list.length - 1; i >= 0; i -= 1) if (fn(list[i]!)) return i;
  return -1;
}
