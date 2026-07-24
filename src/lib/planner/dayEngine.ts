/**
 * Centralized planning engine — "vor die Klammer ziehen".
 *
 * Single source of truth for the four PO rules:
 *  1. Hard Overwrite (templates) preserves completed + calendar items.
 *  2. AI is a strict gap filler — never deletes, never shifts.
 *  3. Empty-day fallback: resolve Standardtag, then let AI fill the rest.
 *  4. Frontend zero-tolerance on planner_items (Store A).
 *
 * This module is intentionally pure (no Supabase / no React) so it can be
 * unit-tested and reused by both client and server callers.
 */

// NOTE: applyTemplateSafe / projectTemplateToNow are intentionally NOT used here.
// The PO contract for Template Apply is a RADICAL WIPE — items must land at
// their exact original template times. The UI grays out items in the past.
// `applyTemplateSafe` remains exported from `./dayReplanGuard` for other
// callers (e.g. manual "drag the routine later") but must never re-enter the
// hard-overwrite path or the 21:04 → 23:59 clamp pile-up resurfaces.

export type ItemSource = "template" | "ai" | "manual" | "calendar";

/**
 * Minimal shape used by the engine. Real DB rows carry more fields — the
 * engine only needs these for write-set computation and gap derivation.
 */
export type EngineItem = {
  id?: string;
  position?: number;
  startTime?: string | null; // "HH:MM"
  endTime?: string | null; // "HH:MM"
  estimatedDurationMinutes?: number;
  minDurationSeconds?: number;
  source?: ItemSource | null;
  isLocked?: boolean;
  startTimeIsFixed?: boolean;
  isRoutine?: boolean;
  parentItemId?: string | null;
  completedAt?: string | null;
  label?: string;
  [k: string]: unknown;
};

export type TemplateBackboneItem = Omit<EngineItem, "source"> & {
  source?: "template";
};

export type GapWindow = {
  /** Stable identifier the AI must echo back when proposing items. */
  gapId: string;
  startMin: number;
  endMin: number;
  startHHMM: string;
  endHHMM: string;
  /** Optional anchors for telemetry / explainability. */
  beforeItemId?: string;
  afterItemId?: string;
};

export type HardOverwriteResult<T extends EngineItem> = {
  /** Items the caller MUST preserve (completed + calendar). */
  keep: T[];
  /** Existing item ids the caller must soft-delete. */
  deleteIds: string[];
  /**
   * Existing sacred-child ids whose parent is in `deleteIds`. The caller
   * MUST `UPDATE parent_item_id = NULL` for these rows in the same DB pass,
   * otherwise the kept row points at a soft-deleted parent (dangling FK).
   */
  orphanIds: string[];
  /** New backbone items to insert, woven around preserved calendar items. */
  insert: TemplateBackboneItem[];
  /** Telemetry — always 0 since the radical-wipe contract forbids shifting. */
  shiftedByMinutes: number;
  bumpedBackboneCount: number;
};

export type DeriveGapWindowsOptions = {
  /** Berlin minutes-of-day for "now". Items strictly before are clipped. */
  nowMin?: number;
  /** Inclusive lower bound; defaults to first non-fixed item or 06:00. */
  fromMin?: number;
  /** Inclusive upper bound; defaults to end-of-day (24:00). */
  toMin?: number;
  /** Minimum gap width to surface (default 10 min — drop trivial slivers). */
  minGapMin?: number;
};

// ─────────────────────────────────────────────────────────────────────────────
// Time helpers
// ─────────────────────────────────────────────────────────────────────────────

export function parseHHMM(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = value.slice(0, 5).match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const mn = Number(m[2]);
  if (h > 23 || mn > 59) return null;
  return h * 60 + mn;
}

export function formatHHMM(totalMin: number): string {
  const safe = Math.max(0, Math.min(24 * 60, Math.round(totalMin)));
  const h = Math.floor(safe / 60) % 24;
  const m = safe % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function itemDurationMin(it: EngineItem): number {
  if (it.estimatedDurationMinutes && it.estimatedDurationMinutes > 0) {
    return it.estimatedDurationMinutes;
  }
  if (it.minDurationSeconds && it.minDurationSeconds > 0) {
    return Math.ceil(it.minDurationSeconds / 60);
  }
  const s = parseHHMM(it.startTime);
  const e = parseHHMM(it.endTime);
  if (s != null && e != null && e > s) return e - s;
  return 0;
}

function itemStartMin(it: EngineItem): number | null {
  return parseHHMM(it.startTime);
}

function itemEndMin(it: EngineItem): number | null {
  const e = parseHHMM(it.endTime);
  if (e != null) return e;
  const s = itemStartMin(it);
  if (s == null) return null;
  const d = itemDurationMin(it);
  return d > 0 ? s + d : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Rule 1 — Hard overwrite with calendar protection
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Day classification — drives sacred-item selection in `computeHardOverwrite`.
 *  - `today`: keep completed AND calendar items (history is sacred).
 *  - `future`: keep ONLY calendar items. The PO mandate is "radical wipe":
 *    a stale completion stamp must never survive a fresh template apply on a
 *    future day, otherwise the new backbone weaves around a ghost.
 */
export type DayClass = "today" | "future";

/**
 * Items that templates and AI must never delete or shift.
 * - Calendar items: external sync; doctor's appointments etc. (always sacred)
 * - Completed items: history is sacred — but only on TODAY.
 */
export function isSacredItem(it: EngineItem, dayClass: DayClass = "today"): boolean {
  if (it.source === "calendar") return true;
  if (dayClass === "today" && it.completedAt) return true;
  return false;
}

/**
 * Build the keep/delete/insert write-set for "apply a Standardtag".
 *
 * - `keep`: sacred items per `dayClass` (today → completed + calendar,
 *   future → calendar only; PO "radical wipe" mandate).
 * - `deleteIds`: every other existing item id is soft-deleted.
 * - `insert`: the template backbone at its original clock times, woven only
 *   around preserved calendar items (slots that would overlap a calendar item
 *   are bumped to the next free minute past the calendar item's end).
 */
export function computeHardOverwrite<T extends EngineItem>(
  existing: T[],
  backbone: TemplateBackboneItem[],
  opts: { dayDate: string; now?: Date; dayClass?: DayClass } = { dayDate: "" },
): HardOverwriteResult<T> {
  const dayClass: DayClass = opts.dayClass ?? "today";
  // Pass 1 — per-row sacredness (completed / calendar). NO upward propagation:
  // a single completed child must NOT save its non-completed parent routine
  // from the wipe. The orphaned child is detached (parent_item_id = NULL) by
  // the caller using the `orphanIds` set we return below.
  const sacredIds = new Set<string>();
  for (const it of existing) {
    if (isSacredItem(it, dayClass) && it.id) sacredIds.add(it.id);
  }

  // Pass 2 — initial keep/delete split.
  const keep: T[] = [];
  const initialDeleteIds = new Set<string>();
  for (const it of existing) {
    if (!it.id) continue;
    if (sacredIds.has(it.id)) keep.push(it);
    else initialDeleteIds.add(it.id);
  }

  // Pass 3 — propagate deletes DOWN: any non-sacred child whose parent is
  // being deleted must also be deleted (no orphaned subtrees of *non-sacred*
  // items). Sacred children are intentionally skipped here — they're kept
  // and reported in `orphanIds` so the caller can NULL their parent FK.
  let changed = true;
  while (changed) {
    changed = false;
    for (const it of existing) {
      if (!it.id || !it.parentItemId) continue;
      if (initialDeleteIds.has(it.id)) continue;
      if (sacredIds.has(it.id)) continue;
      if (initialDeleteIds.has(it.parentItemId)) {
        initialDeleteIds.add(it.id);
        changed = true;
      }
    }
  }
  const deleteIds = Array.from(initialDeleteIds);

  // Pass 4 — collect orphan ids: sacred children whose parent will be deleted.
  const orphanIds: string[] = [];
  for (const it of keep) {
    if (it.parentItemId && initialDeleteIds.has(it.parentItemId)) {
      if (it.id) orphanIds.push(it.id);
    }
  }

  // Backbone goes in VERBATIM — no projection, no shift. Original template
  // times are inserted at their original clock positions (e.g. 08:00 stays
  // 08:00 even if "now" is 21:04). The UI is responsible for displaying past
  // items as historical/grayed.
  //
  // The ONLY allowed mutation is "weave around preserved calendar items":
  // doctor's appointments are sacred, so a template slot overlapping one is
  // bumped to the wall's end. This is intentional and bounded.
  const calendarWalls = keep
    .filter((it) => it.source === "calendar")
    .map((it) => {
      const s = itemStartMin(it);
      const e = itemEndMin(it);
      return s != null && e != null && e > s ? { startMin: s, endMin: e } : null;
    })
    .filter((x): x is { startMin: number; endMin: number } => x != null)
    .sort((a, b) => a.startMin - b.startMin);

  let bumped = 0;
  const woven: TemplateBackboneItem[] = backbone.map((it) => {
    const s = itemStartMin(it);
    const dur = itemDurationMin(it);
    if (s == null) return it; // no time anchor → caller positions by segment
    let candidateStart = s;
    let candidateEnd = s + dur;
    let didBump = false;
    for (const wall of calendarWalls) {
      const overlaps =
        candidateStart < wall.endMin && candidateEnd > wall.startMin;
      if (overlaps) {
        candidateStart = wall.endMin;
        candidateEnd = candidateStart + dur;
        didBump = true;
      }
    }
    if (!didBump) return it;
    bumped += 1;
    return {
      ...it,
      startTime: formatHHMM(candidateStart),
      endTime: dur > 0 ? formatHHMM(candidateEnd) : it.endTime ?? null,
    };
  });

  return {
    keep,
    deleteIds,
    orphanIds,
    insert: woven,
    shiftedByMinutes: 0,
    bumpedBackboneCount: bumped,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Rule 2 — AI as a strict gap filler
// ─────────────────────────────────────────────────────────────────────────────

/**
 * An item is a "fixed wall" the AI must NEVER cross or move:
 *  - completed
 *  - calendar
 *  - explicit `startTimeIsFixed`
 *  - `isLocked` (parent-pinned)
 *  - routine parent (its children own the slot)
 */
export function isFixedWall(it: EngineItem): boolean {
  if (it.completedAt) return true;
  if (it.source === "calendar") return true;
  if (it.startTimeIsFixed) return true;
  if (it.isLocked) return true;
  if (it.isRoutine && !it.parentItemId) return true;
  return false;
}

/**
 * Wider wall predicate used by gap derivation. Any timed, non-completed
 * planned item is a wall for AI gap-fill purposes — otherwise the AI sees
 * the whole day as one giant gap and proposes items that overlap real plans.
 * Completed items are NOT walls here: their slots are reclaimable.
 */
export function isGapDerivationWall(it: EngineItem): boolean {
  if (isFixedWall(it)) return true;
  return !it.completedAt && itemStartMin(it) != null;
}

/**
 * Build synthetic walls covering routine-parent spans. A routine parent
 * without its own `startTime` (only children carry times) is otherwise
 * invisible to gap derivation — the AI then proposes items inside the
 * routine's clock band and the timeline visually "unpacks" the plate.
 * The span is `[min(child.start), max(child.end))`.
 */
function buildRoutineParentWalls(items: EngineItem[]) {
  const childrenByParent = new Map<string, EngineItem[]>();
  for (const it of items) {
    if (!it.parentItemId) continue;
    const list = childrenByParent.get(it.parentItemId) ?? [];
    list.push(it);
    childrenByParent.set(it.parentItemId, list);
  }
  const synthetic: Array<{ startMin: number; endMin: number; id: string | undefined }> = [];
  for (const it of items) {
    if (!it.id || !it.isRoutine || it.parentItemId) continue;
    if (itemStartMin(it) != null) continue; // already a real wall
    const kids = childrenByParent.get(it.id) ?? [];
    let minStart: number | null = null;
    let maxEnd: number | null = null;
    for (const k of kids) {
      if (k.completedAt) continue;
      const s = itemStartMin(k);
      const e = itemEndMin(k);
      if (s == null) continue;
      if (minStart == null || s < minStart) minStart = s;
      const end = e ?? s;
      if (maxEnd == null || end > maxEnd) maxEnd = end;
    }
    if (minStart == null || maxEnd == null) continue;
    synthetic.push({ startMin: minStart, endMin: Math.max(maxEnd, minStart), id: it.id });
  }
  return synthetic;
}

/**
 * Derive gap windows the AI is allowed to fill.
 * Walls = fixed items + every other timed, non-completed planned item +
 * synthetic spans for routine parents that have no `startTime` of their own.
 *
 * Bounds: `fromMin` / `toMin` (when provided) are HARD. The tail gap NEVER
 * exceeds `toMin`. When `toMin` is omitted the day ends at 24:00.
 */
export function deriveGapWindows(
  items: EngineItem[],
  opts: DeriveGapWindowsOptions = {},
): GapWindow[] {
  const minGap = opts.minGapMin ?? 10;
  const dayEnd = Math.min(opts.toMin ?? 24 * 60, 24 * 60);
  const dayStart = Math.max(opts.fromMin ?? 0, opts.nowMin ?? 0);
  if (dayEnd <= dayStart) return [];

  type Wall = { startMin: number; endMin: number; id: string | undefined };
  const realWalls: Wall[] = items
    .filter(isGapDerivationWall)
    .map((it): Wall | null => {
      const s = itemStartMin(it);
      const e = itemEndMin(it);
      if (s == null) return null;
      return { startMin: s, endMin: e ?? s, id: it.id };
    })
    .filter((x): x is Wall => x != null);

  const walls: Wall[] = [...realWalls, ...buildRoutineParentWalls(items)].sort(
    (a, b) => a.startMin - b.startMin,
  );

  const gaps: GapWindow[] = [];
  let cursor = dayStart;
  let prevId: string | undefined;
  for (const wall of walls) {
    const gapStart = Math.max(cursor, dayStart);
    const gapEnd = Math.min(wall.startMin, dayEnd);
    if (gapEnd - gapStart >= minGap) {
      gaps.push({
        gapId: `gap-${gapStart}-${gapEnd}`,
        startMin: gapStart,
        endMin: gapEnd,
        startHHMM: formatHHMM(gapStart),
        endHHMM: formatHHMM(gapEnd),
        beforeItemId: prevId,
        afterItemId: wall.id,
      });
    }
    cursor = Math.max(cursor, wall.endMin);
    prevId = wall.id;
  }
  const tailStart = Math.max(cursor, dayStart);
  // Tail gap is clamped to `dayEnd` (toMin) — never escapes the upper bound.
  if (dayEnd - tailStart >= minGap) {
    gaps.push({
      gapId: `gap-${tailStart}-${dayEnd}`,
      startMin: tailStart,
      endMin: dayEnd,
      startHHMM: formatHHMM(tailStart),
      endHHMM: formatHHMM(dayEnd),
      beforeItemId: prevId,
    });
  }
  return gaps;
}

export type AiCandidate = {
  gapId?: string;
  startTime?: string | null;
  endTime?: string | null;
  estimatedDurationMinutes?: number;
  [k: string]: unknown;
};

export type FilterAiCandidatesResult<T extends AiCandidate> = {
  accepted: T[];
  rejected: Array<{ item: T; reason: "outside_gap" | "no_time" | "overlaps_wall" }>;
};

/**
 * Server-side guardrail — drop any AI-proposed item that doesn't fully fit
 * inside one of the derived gap windows, or that overlaps a fixed wall.
 */
export function filterAiCandidatesToGaps<T extends AiCandidate>(
  candidates: T[],
  gaps: GapWindow[],
  walls: EngineItem[],
): FilterAiCandidatesResult<T> {
  const accepted: T[] = [];
  const rejected: FilterAiCandidatesResult<T>["rejected"] = [];
  const wallRanges = walls
    .filter(isFixedWall)
    .map((it) => {
      const s = itemStartMin(it);
      const e = itemEndMin(it);
      return s != null && e != null ? { s, e } : null;
    })
    .filter((x): x is { s: number; e: number } => x != null);

  for (const c of candidates) {
    const s = parseHHMM(c.startTime);
    if (s == null) {
      rejected.push({ item: c, reason: "no_time" });
      continue;
    }
    const e =
      parseHHMM(c.endTime) ??
      (c.estimatedDurationMinutes ? s + c.estimatedDurationMinutes : s + 30);
    const overlapsWall = wallRanges.some((w) => s < w.e && e > w.s);
    if (overlapsWall) {
      rejected.push({ item: c, reason: "overlaps_wall" });
      continue;
    }
    const fitsGap = gaps.some((g) => s >= g.startMin && e <= g.endMin);
    if (!fitsGap) {
      rejected.push({ item: c, reason: "outside_gap" });
      continue;
    }
    accepted.push(c);
  }
  return { accepted, rejected };
}

/**
 * Pure write-set planner for AI gap fill. Type guarantees `deleteIds: []`:
 * the AI surface MUST never delete or shift existing rows. This is the
 * function unit tests assert on; the server wrapper just executes it.
 */
export type PlanAiGapInsertResult<T extends AiCandidate> = {
  insert: T[];
  rejected: FilterAiCandidatesResult<T>["rejected"];
  /** Always empty — encoded in the type so tests can assert it. */
  deleteIds: readonly never[];
};

export function planAiGapInsert<T extends AiCandidate>(
  walls: EngineItem[],
  gaps: GapWindow[],
  candidates: T[],
): PlanAiGapInsertResult<T> {
  const { accepted, rejected } = filterAiCandidatesToGaps(candidates, gaps, walls);
  return { insert: accepted, rejected, deleteIds: [] as const };
}

// ─────────────────────────────────────────────────────────────────────────────
// Rule 3 — Empty day fallback
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Does this day need a Standardtag backbone before AI can fill?
 * True when zero non-sacred items exist AND the day has not been explicitly
 * cleared by the user. A cleared day stays empty forever (or until a template
 * is manually applied) — never auto-bootstrap a cleared day.
 */
export function needsBackbone(
  existing: EngineItem[],
  dayClass: DayClass = "today",
  opts: { clearedAt?: string | null } = {},
): boolean {
  if (opts.clearedAt) return false;
  return existing.every((it) => isSacredItem(it, dayClass));
}

// ─────────────────────────────────────────────────────────────────────────────
// Feature 4 — Routine "Plate" auto-roll-up
// ─────────────────────────────────────────────────────────────────────────────

export type RoutineChildState = {
  id: string;
  is_deleted?: boolean | null;
  completed_at?: string | null;
};

/**
 * Pure predicate used by the server-side rollup. Returns true iff the routine
 * parent should be auto-completed: there is at least one live (non-deleted)
 * child AND every live child has a `completed_at` timestamp.
 */
export function shouldAutoCompleteRoutineParent(
  children: RoutineChildState[],
): boolean {
  const live = children.filter((c) => !c.is_deleted);
  if (live.length === 0) return false;
  return live.every((c) => !!c.completed_at);
}
