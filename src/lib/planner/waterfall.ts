/**
 * Phase 2 + v2 + v3 + **v4 "Dynamic Queue"** — Time-based waterfall engine.
 *
 * Single source of truth for HH:MM start/end computation across every surface:
 * Templates, Live (admin + kid), Future planning, Toolbox previews, and the
 * AI gap-filler. Pure + UI-agnostic ("vor die Klammer ziehen").
 *
 * v4 — Dynamic Queue Anchored by Fixed Times
 *   - The DB invariant (CHECK on `planned_day_items`) is now:
 *       `start_time IS NULL OR start_time_is_fixed = true`.
 *     A flexible row carries NO stored wall-clock — it is pure
 *     `position + estimatedDurationMinutes`. Wall-clock HH:MM is derived
 *     here at render time, never persisted.
 *   - `computeWaterfall` therefore consults `item.startTime` ONLY when
 *     `item.startTimeIsFixed === true`. For every flexible row, the cursor
 *     simply flows from the end of the previous row, clipped by the next
 *     fixed anchor (or 23:59).
 *   - `getDayCapacityMap` exposes the per-segment budget so AI cron paths
 *     can size their inserts against real free minutes between anchors
 *     instead of overfilling the day.
 *   - The "frozen past" UI signal (Zone 1) now keys on `status === "completed"`
 *     instead of stored times, so flexible completed rows stay frozen
 *     against drag/lock without depending on legacy `start_time` values.
 *
 * v3 — "Split Today" (still in effect):
 *   - When `dayClass === "today"` and `nowMin` is supplied, past rows freeze
 *     (`frozen: true`); future rows cascade from `max(cursor, nowMin)`; gaps
 *     fully behind `nowMin` are never emitted, and a boundary gap is clipped
 *     to start at `nowMin`.
 *
 *   - When `dayClass === "future"` (default) or `nowMin` is omitted, the
 *     engine behavior is identical to v2 — Queue tab / templates / etc.
 *     remain fully dynamic with no past-freeze.
 */
import type { PlannerQueueItem } from "@/types/elija";

export type WaterfallRow = {
  kind: "item";
  item: PlannerQueueItem;
  computedStart: string; // HH:MM
  computedEnd: string; // HH:MM
  /** True when this row's start time was pinned by the user. */
  isFixed: boolean;
  /** True when the row sits entirely in the "Frozen Past" (Zone 1).
   *  Callers should treat the row as read-only (no drag/lock/complete). */
  frozen: boolean;
};

export type GapRow = {
  kind: "gap";
  start: string; // HH:MM
  end: string; // HH:MM
  durationMinutes: number;
  /** Position in the source list at which a fill should be inserted. */
  insertAt: number;
};

export type WaterfallNode = WaterfallRow | GapRow;

const DEFAULT_DURATION_MIN = 15;
const MIN_GAP_TO_SHOW = 10;
/** Hard upper bound for derived wall-clock — never emit "24:00". */
const END_OF_DAY_MIN = 23 * 60 + 59;

export function parseHHMM(value: string | undefined | null): number | null {
  if (!value) return null;
  const m = value.slice(0, 5).match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (Number.isNaN(h) || Number.isNaN(min)) return null;
  return h * 60 + min;
}

/**
 * Wraps values past 23:59 modulo 1440 so a queue that overruns midnight
 * displays the correct next-day clock time (e.g. 00:15) instead of being
 * clamped to 23:59. Cursor math stays monotonic in raw minutes; only the
 * DISPLAY string wraps. Negative values clamp to 0.
 */
export function formatHHMM(totalMinutes: number): string {
  const rounded = Math.round(totalMinutes);
  const clamped = rounded < 0 ? 0 : rounded;
  const wrapped = clamped % (24 * 60);
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Estimated minutes for a single row, falling back to timer / default.
 *  When `childItems` is provided and this row is a routine without an explicit
 *  duration, the routine duration falls back to the SUM of children. */
export function getEstimatedDurationMinutes(
  item: Pick<PlannerQueueItem, "estimatedDurationMinutes" | "minDurationSeconds" | "isRoutine">,
  childItems?: PlannerQueueItem[],
): number {
  if (item.estimatedDurationMinutes && item.estimatedDurationMinutes > 0) {
    return item.estimatedDurationMinutes;
  }
  if (item.minDurationSeconds && item.minDurationSeconds > 0) {
    return Math.max(1, Math.round(item.minDurationSeconds / 60));
  }
  if (item.isRoutine && childItems && childItems.length > 0) {
    const sum = childItems.reduce(
      (acc, c) => acc + getEstimatedDurationMinutes(c),
      0,
    );
    if (sum > 0) return sum;
  }
  return DEFAULT_DURATION_MIN;
}

/**
 * The wall-clock start a row should anchor to. v4 rule: ONLY consult
 * `startTime` when `startTimeIsFixed === true`. Flexible rows never expose
 * a stored start to the engine, even if a legacy row still carries one.
 */
function fixedAnchorMinutes(item: PlannerQueueItem): number | null {
  if (!item.startTimeIsFixed) return null;
  return parseHHMM(item.startTime ?? null);
}

/**
 * Effective day-start: the wall-clock time at which the day truly begins,
 * derived from the first top-level item. Returns null when the list is empty
 * or no item carries a start hint.
 *
 * The AI gap-filler / Bear MUST consult this and refuse to suggest activities
 * earlier than this time.
 */
export function getEffectiveDayStart(items: PlannerQueueItem[]): string | null {
  const top = items
    .filter((it) => !it.parentItemId)
    .slice()
    .sort((a, b) => a.position - b.position);
  for (const it of top) {
    const t = it.startTime ? it.startTime.slice(0, 5) : null;
    if (t && parseHHMM(t) != null) return t;
  }
  return null;
}

export type ComputeWaterfallOptions = {
  /** Explicit anchor for the cursor. When omitted, the engine auto-derives
   *  the day-start from the first item's startTime. */
  dayStart?: string;
  /** When true, treats `items` as a flat list (no parent/child filtering).
   *  Used by the routine drawer to render children. */
  flat?: boolean;
  /** When true (default), never emit a GapRow before the first item. */
  suppressLeadingGap?: boolean;
  /** Day classification. "today" + a numeric `nowMin` activates the
   *  Split-Today engine. Defaults to "future" (no past-freeze). */
  dayClass?: "today" | "future";
  /** Berlin minutes-of-day for "now". Required for Split-Today behavior. */
  nowMin?: number;
};

export function computeWaterfall(
  items: PlannerQueueItem[],
  options?: ComputeWaterfallOptions,
): WaterfallNode[] {
  const suppressLeading = options?.suppressLeadingGap ?? true;
  const todayMode =
    options?.dayClass === "today" && typeof options?.nowMin === "number";
  const nowMin = todayMode ? (options!.nowMin as number) : -1;

  // Build top-level walking list + children map (skip filtering in flat mode).
  const childrenByParent = new Map<string, PlannerQueueItem[]>();
  if (!options?.flat) {
    for (const it of items) {
      if (it.parentItemId) {
        const arr = childrenByParent.get(it.parentItemId) ?? [];
        arr.push(it);
        childrenByParent.set(it.parentItemId, arr);
      }
    }
  }
  const walking = options?.flat ? items : items.filter((it) => !it.parentItemId);

  // Resolve cursor anchor: explicit option wins, else first item's startTime,
  // else 06:00 as a last-resort fallback (only matters for empty lists).
  const firstItemStart = walking[0]?.startTime
    ? parseHHMM(walking[0].startTime.slice(0, 5))
    : null;
  const explicitStart = options?.dayStart ? parseHHMM(options.dayStart) : null;
  let cursor = explicitStart ?? firstItemStart ?? 6 * 60;
  const nodes: WaterfallNode[] = [];

  // True once we've passed the past-zone and are emitting Zone-2 (fluid) rows.
  // Used to seed the cursor to `nowMin` exactly once at the zone boundary.
  let crossedIntoFluid = false;

  // v4.1 — Trapped-flexible fix. Precompute the index of the LAST fixed
  // anchor whose effective end is in the past. Until we walk past it, the
  // cursor must NOT jump to `nowMin`, and any flexible row in that prefix
  // is rendered frozen (it was missed / skipped in reality).
  let lastPastFixedIdx = -1;
  if (todayMode) {
    walking.forEach((it, idx) => {
      const fStart = fixedAnchorMinutes(it);
      if (fStart == null) return;
      const stored = parseHHMM(it.endTime ?? null);
      const dur = getEstimatedDurationMinutes(it, childrenByParent.get(it.id));
      const effEnd = stored ?? fStart + dur;
      if (effEnd <= nowMin) lastPastFixedIdx = idx;
    });
  }

  walking.forEach((item, idx) => {
    const fixedStart = fixedAnchorMinutes(item);
    const storedEnd = parseHHMM(item.endTime ?? null);
    const dur = getEstimatedDurationMinutes(item, childrenByParent.get(item.id));
    // A fixed row's "effective end" is `endTime` if stored, else
    // `startTime + duration`. For flexible rows, both are derived.
    const fixedEffEnd =
      fixedStart != null ? storedEnd ?? fixedStart + dur : null;

    // ── Zone 1a: a FIXED row that has already finished — freeze it. ────────
    if (
      todayMode &&
      fixedStart != null &&
      fixedEffEnd != null &&
      fixedEffEnd <= nowMin
    ) {
      nodes.push({
        kind: "item",
        item,
        computedStart: formatHHMM(fixedStart),
        computedEnd: formatHHMM(fixedEffEnd),
        isFixed: true,
        frozen: true,
      });
      cursor = Math.max(cursor, fixedEffEnd);
      return;
    }

    // ── Zone 1c (trapped flexible): a flexible row that physically precedes
    //    a fixed anchor already in the past. The visual list keeps source
    //    order, but the row must be frozen and never seed the cursor to
    //    `nowMin` — it semantically "happened" (or was missed) before the
    //    past anchor.
    if (todayMode && fixedStart == null && idx <= lastPastFixedIdx) {
      const start = cursor;
      const end = start + dur;
      nodes.push({
        kind: "item",
        item,
        computedStart: formatHHMM(start),
        computedEnd: formatHHMM(end),
        isFixed: false,
        frozen: true,
      });
      cursor = end;
      return;
    }

    // ── Zone boundary: seed the cursor to `nowMin` exactly once when we
    //    enter the fluid section. Past gaps are NEVER emitted; a gap that
    //    straddles `nowMin` is clipped to start at `nowMin`. Deferred until
    //    we are past every past fixed anchor (Zone 1c above).
    if (todayMode && !crossedIntoFluid && idx > lastPastFixedIdx) {
      crossedIntoFluid = true;
      if (cursor < nowMin) cursor = nowMin;
    }

    // ── Idempotent fluid-zone floor (v4.2 "Past-Insertion" fix).
    //    Any flexible, non-frozen row in today-mode whose cursor still sits
    //    in the past gets bumped to `nowMin`. This makes the engine
    //    structurally safe against:
    //      • a legacy non-fixed `startTime` leaking into `firstItemStart`
    //        and seeding the cursor at 06:00,
    //      • a mis-set `lastPastFixedIdx` delaying the one-shot boundary
    //        jump above.
    //    Without this floor, dropping a new flexible item onto an empty
    //    Live view at 23:00 rendered it at 06:00 + frozen.
    if (
      todayMode &&
      fixedStart == null &&
      item.status !== "completed" &&
      idx > lastPastFixedIdx &&
      cursor < nowMin
    ) {
      cursor = nowMin;
    }


    // ── Boundary row: a FIXED row that is currently running. ──────────────
    if (
      todayMode &&
      fixedStart != null &&
      fixedEffEnd != null &&
      fixedStart < nowMin &&
      fixedEffEnd > nowMin
    ) {
      nodes.push({
        kind: "item",
        item,
        computedStart: formatHHMM(fixedStart),
        computedEnd: formatHHMM(fixedEffEnd),
        isFixed: true,
        frozen: false,
      });
      cursor = Math.max(cursor, fixedEffEnd);
      return;
    }

    // ── Zone 1b: a flexible row that already COMPLETED. Render at its
    //    derived window (using the current cursor) and freeze it so the UI
    //    disables mutation. Stored `start_time` is intentionally ignored —
    //    flexible rows never carry one post-migration.
    if (todayMode && item.status === "completed") {
      const start = cursor;
      const end = start + dur;
      nodes.push({
        kind: "item",
        item,
        computedStart: formatHHMM(start),
        computedEnd: formatHHMM(end),
        isFixed: false,
        frozen: true,
      });
      cursor = end;
      return;
    }

    // ── Zone 2 (or any future-day item): the existing fluid behavior, with
    //    a past-gap clip applied at the zone boundary.
    if (fixedStart != null) {
      const isLeading = idx === 0;
      const showGap = !isLeading || !suppressLeading;
      if (showGap) {
        let gapStart = cursor;
        let gapEnd = fixedStart;
        if (todayMode) {
          if (gapEnd <= nowMin) {
            // entire gap in past — never emit
            gapEnd = gapStart;
          } else if (gapStart < nowMin) {
            gapStart = nowMin;
          }
        }
        if (gapEnd - gapStart >= MIN_GAP_TO_SHOW) {
          nodes.push({
            kind: "gap",
            start: formatHHMM(gapStart),
            end: formatHHMM(gapEnd),
            durationMinutes: gapEnd - gapStart,
            insertAt: idx,
          });
        }
      }
      cursor = fixedStart;
    }
    const start = cursor;
    const end = cursor + dur;
    nodes.push({
      kind: "item",
      item,
      computedStart: formatHHMM(start),
      computedEnd: formatHHMM(end),
      isFixed: fixedStart != null,
      frozen: false,
    });
    cursor = end;
  });


  return nodes;
}

/** Children of a routine, sorted by position. */
export function getRoutineChildren(
  items: PlannerQueueItem[],
  parentId: string,
): PlannerQueueItem[] {
  return items
    .filter((it) => it.parentItemId === parentId)
    .slice()
    .sort((a, b) => a.position - b.position);
}

/**
 * Child rows of a routine with computed start/end times that inherit from the
 * parent's effective start. This is the single helper the routine drawer
 * should use — no recursive `computeWaterfall` calls in components.
 */
export function getChildRows(
  items: PlannerQueueItem[],
  parentId: string,
  parentStart: string | null | undefined,
): WaterfallRow[] {
  const children = getRoutineChildren(items, parentId);
  if (children.length === 0) return [];
  const nodes = computeWaterfall(children, {
    flat: true,
    dayStart: parentStart ?? undefined,
    suppressLeadingGap: true,
  });
  return nodes.filter((n): n is WaterfallRow => n.kind === "item");
}

// ────────────────────────────────────────────────────────────────────────────
// v4 — Capacity Map (AI guardrail)
// ────────────────────────────────────────────────────────────────────────────

export type CapacitySegment = {
  /** Wall-clock window in minutes-of-day. */
  fromMin: number;
  toMin: number;
  /** Id of the fixed anchor that closes this segment (`null` for the tail
   *  segment that runs until end-of-day). */
  anchorAfterId: string | null;
  /** Window length (`toMin - fromMin`). */
  capacityMin: number;
  /** Sum of estimated durations of flexible rows currently scheduled in
   *  this segment. */
  plannedMin: number;
  /** `capacityMin - plannedMin`, clamped at 0. The AI must NEVER insert
   *  more than this many minutes worth of activities into the segment. */
  freeMin: number;
  /** Flexible rows that already live in this segment, in order. */
  rows: PlannerQueueItem[];
};

export type DayCapacityMap = {
  /** Wall-clock minute the day starts (first fixed anchor or derived). */
  dayStartMin: number;
  segments: CapacitySegment[];
};

/**
 * Slice the day into segments bounded by fixed anchors, and report
 * remaining free capacity per segment. AI cron paths (`rolling-horizon`,
 * `proactive-prep`, `executive-scaffold`, `adaptive-replanning`) MUST
 * consult this and reject any draft whose per-segment minutes exceed
 * `freeMin`.
 *
 * Top-level only (children are summed via their routine parent's duration).
 * When `nowMin` is supplied, segments fully behind `now` are dropped and
 * the leading segment is clipped to start at `now`.
 */
export function getDayCapacityMap(
  items: PlannerQueueItem[],
  nowMin?: number,
): DayCapacityMap {
  const top = items
    .filter((it) => !it.parentItemId)
    .slice()
    .sort((a, b) => a.position - b.position);

  const childrenByParent = new Map<string, PlannerQueueItem[]>();
  for (const it of items) {
    if (it.parentItemId) {
      const arr = childrenByParent.get(it.parentItemId) ?? [];
      arr.push(it);
      childrenByParent.set(it.parentItemId, arr);
    }
  }

  // Day starts at the earliest fixed anchor, or the first item's startTime,
  // or 06:00 as a last resort.
  const firstFixed = top
    .map(fixedAnchorMinutes)
    .find((m): m is number => m != null);
  const firstStartHint = top[0]?.startTime
    ? parseHHMM(top[0].startTime.slice(0, 5))
    : null;
  const dayStartMin = firstFixed ?? firstStartHint ?? 6 * 60;

  const segments: CapacitySegment[] = [];
  let segStart = dayStartMin;
  let segRows: PlannerQueueItem[] = [];
  let segPlanned = 0;

  const flush = (segEnd: number, anchorAfterId: string | null) => {
    const capacity = Math.max(0, segEnd - segStart);
    segments.push({
      fromMin: segStart,
      toMin: segEnd,
      anchorAfterId,
      capacityMin: capacity,
      plannedMin: segPlanned,
      freeMin: Math.max(0, capacity - segPlanned),
      rows: segRows,
    });
    segStart = segEnd;
    segRows = [];
    segPlanned = 0;
  };

  for (const it of top) {
    const anchor = fixedAnchorMinutes(it);
    if (anchor != null) {
      // Close current segment at the anchor.
      flush(anchor, it.id);
      // The fixed anchor itself "consumes" its own duration as part of the
      // NEXT segment (it is the floor, not a flexible occupant).
      const dur = getEstimatedDurationMinutes(it, childrenByParent.get(it.id));
      segStart = anchor + dur;
      continue;
    }
    segRows.push(it);
    segPlanned += getEstimatedDurationMinutes(it, childrenByParent.get(it.id));
  }
  // Tail segment runs until end-of-day.
  flush(END_OF_DAY_MIN, null);

  // Optional `nowMin` clip: drop fully-past segments, clip the boundary one.
  if (typeof nowMin === "number") {
    const clipped: CapacitySegment[] = [];
    for (const seg of segments) {
      if (seg.toMin <= nowMin) continue;
      if (seg.fromMin < nowMin) {
        const newFrom = nowMin;
        const newCap = Math.max(0, seg.toMin - newFrom);
        clipped.push({
          ...seg,
          fromMin: newFrom,
          capacityMin: newCap,
          freeMin: Math.max(0, newCap - seg.plannedMin),
        });
      } else {
        clipped.push(seg);
      }
    }
    return { dayStartMin, segments: clipped };
  }

  return { dayStartMin, segments };
}
