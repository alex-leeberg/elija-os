/**
 * SharedQueueEditor — Phase 1 + Phase 2 rewrite.
 *
 * Phase 1: long-press DnD via @dnd-kit (PointerSensor + TouchSensor with
 *          activationConstraint { delay: 280, tolerance: 8 }) so finger
 *          scrolling on mobile never accidentally lifts a row.
 *
 * Phase 2: time-based "waterfall" view — segments are gone; rows are walked
 *          via computeWaterfall() which produces an ordered list of items
 *          (with computed HH:MM start/end) and synthetic Gap blocks between
 *          fixed anchors. Fixed anchors render bold/black with a top border;
 *          calculated rows render in a light gray. Gaps render as dashed
 *          cards with a "🐻 Fill gap" button wired to onFillGap.
 *
 * Drawer adds two new controls (Phase 2):
 *   - "Estimated duration (min)" — patches estimatedDurationMinutes
 *   - "Pin start time" toggle    — patches startTimeIsFixed
 */
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, Bot, CalendarDays, Check, ChevronRight, Clock, GripVertical, Hourglass, Layers, Lock, LockOpen, Sparkles, Trash2, User } from "lucide-react";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { JumpToNowChip } from "@/components/admin/JumpToNowChip";
import { berlinMinutesSinceMidnight, hhmmToMinutes } from "@/lib/time/berlinNow";
import { useConceptImageMap } from "@/lib/symbols/useConceptImageMap";


import {
  BuilderBar,
  BUILDER_DRAG_MIME,
  type BuilderConcept,
} from "@/components/admin/BuilderBar";
import { UniversalIcon, universalSourceFromPlannerItem } from "@/components/admin/UniversalIcon";
import { ActiveTimerCell } from "@/components/admin/ActiveTimerCell";
import { IconPickerDrawer } from "@/components/admin/IconPickerDrawer";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { AsyncButton } from "@/components/ui/async-button";

import type { AvailableTag } from "@/components/admin/TagFilterBar";
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { normalizeDaySegment, type DaySegment } from "@/lib/planner/daySegments";
import type { PlannerQueueItem } from "@/types/elija";
import {
  computeWaterfall,
  type GapRow,
  type WaterfallRow,
} from "@/lib/planner/waterfall";
import { resolveNowAnchor, rowIsVisuallyPast } from "@/lib/planner/nowAnchor";
import { cn } from "@/lib/utils";

export type DropPayload = {
  conceptId: string;
  label: string;
  glyph: string;
  defaultMinDurationSeconds?: number;
  defaultEstimatedDurationMinutes?: number | null;
};

export type ActiveTimerSnapshot = {
  plannerItemId: string;
  cloudPlannerItemId?: string | null;
  conceptId: string;
  label: string;
  startedAt: string;
  durationSeconds: number;
};

export type RoutineColor = "blue" | "pink" | "mint" | "peach" | "lavender";
export const ROUTINE_COLORS: RoutineColor[] = ["blue", "pink", "mint", "peach", "lavender"];

export type SharedQueueEditorProps = {
  items: PlannerQueueItem[];
  mode: "draft" | "live";
  theme?: "default" | "blue";
  concepts?: BuilderConcept[];
  availableTags?: AvailableTag[];
  savedRoutines?: import("@/lib/admin/useSavedRoutines").SavedRoutine[];
  onDeleteSavedRoutine?: (savedRoutineId: string) => void;

  onReorder: (items: PlannerQueueItem[]) => void;
  onPatch: (itemId: string, patch: Partial<PlannerQueueItem>) => void;
  onRemove?: (itemId: string) => Promise<unknown> | void;
  onDropConcept: (
    payload: DropPayload,
    segment: DaySegment,
    afterItemId: string | undefined,
    insertAt: number,
  ) => void;
  onDropSavedRoutine?: (
    savedRoutineId: string,
    segment: DaySegment,
    afterItemId: string | undefined,
    insertAt: number,
  ) => void;
  onAddConcept?: (concept: BuilderConcept) => void;
  onComplete?: (itemId: string) => void;
  onToggleLock?: (itemId: string, nextLocked: boolean) => void;
  onFillGap?: (fromTime: string, toTime: string) => void | Promise<void>;
  hideEmptyPastSegments?: boolean;

  onConvertToRoutine?: (itemId: string, color: RoutineColor) => void;
  onAddChild?: (parentId: string, concept: BuilderConcept) => void;
  onSaveAsToolboxRoutine?: (itemId: string) => void | Promise<void>;
  /** Feature 4 — inline ✓ on a routine row: completes parent + all live
   *  children server-side. Only wired in `live` mode. */
  onCompleteRoutine?: (parentItemId: string) => void;
  nested?: boolean;
  /** When rendering nested children (routine drawer), the parent routine's
   *  computed start time. Passed to the waterfall engine as `dayStart` so
   *  children inherit the parent's start instead of defaulting to 06:00. */
  parentStartTime?: string;

  /** Split-Today engine hint. When "today", the editor treats rows whose
   *  stored end is in the past as frozen (Zone 1) and rejects drops on
   *  them; future-day editors should pass "future" (default). */
  dayClass?: "today" | "future";
  /** Berlin minutes-of-day for "now". When supplied, the nested editor
   *  inherits the parent's Split-Today boundary so children inside a
   *  routine drawer correctly ghost out for past times. */
  nowMin?: number;

  activeTimer?: ActiveTimerSnapshot | null;
};

function readDropPayload(event: React.DragEvent): DropPayload | null {
  const json = event.dataTransfer.getData("application/json");
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as DropPayload;
    if (!parsed.conceptId) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isConceptDrag(event: React.DragEvent): boolean {
  return event.dataTransfer.types.includes(BUILDER_DRAG_MIME);
}

const SAVED_ROUTINE_MIME = "application/x-elija-saved-routine";

function isSavedRoutineDrag(event: React.DragEvent): boolean {
  return event.dataTransfer.types.includes(SAVED_ROUTINE_MIME);
}

function readSavedRoutineId(event: React.DragEvent): string | null {
  const id = event.dataTransfer.getData(SAVED_ROUTINE_MIME);
  return id || null;
}

function StickyBuilderBar({
  concepts,
  availableTags,
  savedRoutines,
  onDeleteSavedRoutine,
  onPick,
  sticky = true,
}: {
  concepts: BuilderConcept[];
  availableTags: AvailableTag[];
  savedRoutines?: import("@/lib/admin/useSavedRoutines").SavedRoutine[];
  onDeleteSavedRoutine?: (id: string) => void;
  onPick?: (concept: BuilderConcept) => void;
  sticky?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const h = el.offsetHeight;
      el.style.setProperty("--builder-bar-h", `${h}px`);
      document.documentElement.style.setProperty("--builder-bar-h", `${h}px`);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        "z-40 mb-2 rounded-2xl border border-border/50 bg-card/80 p-2 shadow-sm backdrop-blur-md",
        sticky && "sticky top-[calc(var(--admin-header-h,0px)+4px)]",
      )}
    >
      <BuilderBar
        concepts={concepts}
        availableTags={availableTags}
        savedRoutines={savedRoutines}
        onDeleteSavedRoutine={onDeleteSavedRoutine}
        onPickConcept={onPick}
      />
    </div>

  );
}


function useFormatDuration() {
  const { t } = useTranslation(["planner"]);
  return (min: number): string => {
    if (min < 60) return t("planner:queueEditor.minFree", { min });
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m === 0 ? t("planner:queueEditor.hFree", { h }) : t("planner:queueEditor.hMinFree", { h, min: m });
  };
}

const ROUTINE_BG: Record<RoutineColor, string> = {
  blue: "bg-[var(--routine-blue-bg)] text-[var(--routine-blue-fg)]",
  pink: "bg-[var(--routine-pink-bg)] text-[var(--routine-pink-fg)]",
  mint: "bg-[var(--routine-mint-bg)] text-[var(--routine-mint-fg)]",
  peach: "bg-[var(--routine-peach-bg)] text-[var(--routine-peach-fg)]",
  lavender: "bg-[var(--routine-lavender-bg)] text-[var(--routine-lavender-fg)]",
};

export function SharedQueueEditor(props: SharedQueueEditorProps) {
  const { t } = useTranslation(["planner"]);
  const {
    items,
    mode,
    theme = "default",
    concepts,
    availableTags,
    savedRoutines,
    onDeleteSavedRoutine,
    onReorder,
    onPatch,
    onRemove,
    onDropConcept,
    onDropSavedRoutine,
    onAddConcept,
    onComplete,
    onToggleLock,
    onFillGap,
    onConvertToRoutine,
    onAddChild,
    onSaveAsToolboxRoutine,
    onCompleteRoutine,
    nested = false,
    parentStartTime,
    dayClass = "future",
    nowMin: nowMinProp,
    activeTimer,
  } = props;
  const isLive = mode === "live";

  const orderedByPosition = useMemo(
    () => items.slice().sort((a, b) => a.position - b.position),
    [items],
  );

  // Optimistic local reorder: when the user drops a sortable, we paint the
  // new order instantly before the parent mutation round-trips. The effect
  // below reconciles (clears the override) once incoming `items` reflects
  // the same id sequence — or any structural change (add/remove/parent).
  const [optimisticOrderIds, setOptimisticOrderIds] = useState<string[] | null>(null);

  const ordered = useMemo(() => {
    if (!optimisticOrderIds) return orderedByPosition;
    const byId = new Map(orderedByPosition.map((i) => [i.id, i]));
    const out: PlannerQueueItem[] = [];
    for (const id of optimisticOrderIds) {
      const it = byId.get(id);
      if (it) {
        out.push(it);
        byId.delete(id);
      }
    }
    for (const remaining of byId.values()) out.push(remaining);
    return out;
  }, [orderedByPosition, optimisticOrderIds]);

  useEffect(() => {
    if (!optimisticOrderIds) return;
    const currentIds = orderedByPosition.map((i) => i.id);
    if (currentIds.length !== optimisticOrderIds.length) {
      setOptimisticOrderIds(null);
      return;
    }
    for (let i = 0; i < currentIds.length; i++) {
      if (currentIds[i] !== optimisticOrderIds[i]) return;
    }
    setOptimisticOrderIds(null);
  }, [orderedByPosition, optimisticOrderIds]);

  const childrenByParent = useMemo(() => {
    const map = new Map<string, PlannerQueueItem[]>();
    for (const it of ordered) {
      if (it.parentItemId) {
        const arr = map.get(it.parentItemId) ?? [];
        arr.push(it);
        map.set(it.parentItemId, arr);
      }
    }
    for (const arr of map.values()) arr.sort((a, b) => a.position - b.position);
    return map;
  }, [ordered]);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [openRoutineId, setOpenRoutineId] = useState<string | null>(null);
  
  const handleFieldFocus = useCallback((event: React.FocusEvent<HTMLElement>) => {
    const target = event.currentTarget;
    window.setTimeout(() => {
      try {
        target.scrollIntoView({ block: "center", behavior: "smooth" });
      } catch {
        /* no-op */
      }
    }, 200);
  }, []);
  const editingItem = useMemo(
    () => ordered.find((i) => i.id === editingItemId) ?? null,
    [ordered, editingItemId],
  );
  const openRoutine = useMemo(
    () => ordered.find((i) => i.id === openRoutineId) ?? null,
    [ordered, openRoutineId],
  );
  const routineChildren = useMemo(
    () => (openRoutineId ? childrenByParent.get(openRoutineId) ?? [] : []),
    [childrenByParent, openRoutineId],
  );

  // Live "now" tracking — list-based UX (no pixel grid).
  // Recomputes every 60s so past/active fade transitions automatically.
  const [nowMinutes, setNowMinutes] = useState<number>(() =>
    berlinMinutesSinceMidnight(),
  );
  useEffect(() => {
    if (!isLive || nested) return;
    const id = window.setInterval(() => {
      setNowMinutes(berlinMinutesSinceMidnight());
    }, 60_000);
    return () => window.clearInterval(id);
  }, [isLive, nested]);

  // Effective "now" boundary: top-level editor uses its own ticking state;
  // nested editors (routine drawer) inherit `nowMin` from the parent so the
  // Split-Today freeze applies to children too.
  const effectiveNowMin = nested ? nowMinProp ?? null : nowMinutes;

  const waterfall = useMemo(
    () =>
      computeWaterfall(ordered, {
        flat: nested,
        dayStart: parentStartTime,
        dayClass,
        nowMin:
          dayClass === "today" && effectiveNowMin != null
            ? effectiveNowMin
            : undefined,
      }),
    [ordered, nested, parentStartTime, dayClass, effectiveNowMin],
  );

  // Resolve the open routine's computed start time so children inherit it
  // instead of defaulting to 06:00 — fixes Bug 2 (routine child inheritance).
  const openRoutineComputedStart = useMemo(() => {
    if (!openRoutineId) return undefined;
    const row = waterfall.find(
      (n) => n.kind === "item" && n.item.id === openRoutineId,
    );
    return row && row.kind === "item" ? row.computedStart : openRoutine?.startTime;
  }, [openRoutineId, waterfall, openRoutine?.startTime]);


  // Anchor target + divider insertion index — single source of truth via
  // pure helper. Includes the Holiday-Queue fallback: when the unanchored
  // waterfall math ends before `now`, we anchor on the FIRST uncompleted
  // row instead of dropping to the bottom of the list.
  // See `mem://design/now-anchor-fallback` — do not "fix" this fallback.
  const nowAnchorResolution = useMemo(() => {
    if (!isLive || nested || dayClass !== "today" || effectiveNowMin == null) {
      return { index: -1, itemId: null };
    }
    return resolveNowAnchor(waterfall, effectiveNowMin);
  }, [waterfall, effectiveNowMin, isLive, nested, dayClass]);
  const nowAnchorItemId = nowAnchorResolution.itemId;

  // Auto-scroll to the active row once on mount / planDate change.
  const didAutoScrollRef = useRef(false);
  useEffect(() => {
    if (!isLive || nested) return;
    if (didAutoScrollRef.current) return;
    if (!nowAnchorItemId) return;
    didAutoScrollRef.current = true;
    // Defer to next paint so the row is in the DOM.
    window.setTimeout(() => {
      const el = document.querySelector(
        `[data-planner-row-id="${nowAnchorItemId}"]`,
      ) as HTMLElement | null;
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);
  }, [isLive, nested, nowAnchorItemId]);


  function timerMatches(item: PlannerQueueItem): boolean {
    if (!activeTimer) return false;
    if (item.id === activeTimer.plannerItemId) return true;
    if (activeTimer.cloudPlannerItemId && item.id === activeTimer.cloudPlannerItemId) return true;
    return false;
  }

  // Split sensors: MouseSensor activates instantly on small move for desktop,
  // TouchSensor uses a long-press so mobile finger-scroll/text-select never
  // accidentally lifts a row. Listeners are bound to the dedicated ⋮⋮ handle.
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Tracks the currently-lifted sortable id so we can render the DragOverlay.
  const [activeDragId, setActiveDragId] = useState<string | null>(null);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  }, []);

  const handleDragCancel = useCallback(() => {
    setActiveDragId(null);
  }, []);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveDragId(null);
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const oldIdx = ordered.findIndex((it) => it.id === active.id);
      const newIdx = ordered.findIndex((it) => it.id === over.id);
      if (oldIdx < 0 || newIdx < 0) return;
      const next = arrayMove(ordered, oldIdx, newIdx);
      // Paint the new order locally NOW so the row never snaps back while
      // the DB mutation flies. The reconciliation effect above clears this
      // override once incoming props catch up.
      setOptimisticOrderIds(next.map((it) => it.id));
      // Defer the parent mutation to the next frame so the optimistic
      // paint commits before any synchronous parent work.
      requestAnimationFrame(() => onReorder(next));
    },
    [ordered, onReorder],
  );

  const handleDropOnRow = useCallback(
    (event: React.DragEvent, item: PlannerQueueItem, position: "before" | "after") => {
      const idx = ordered.findIndex((it) => it.id === item.id);
      const insertAt =
        idx >= 0 ? idx + (position === "after" ? 1 : 0) : ordered.length;
      // For "before" drops, the anchor (`afterItemId`) is the row preceding
      // the target so insertion lands directly above the visible target.
      const anchorIdx = position === "after" ? idx : idx - 1;
      const anchorId = anchorIdx >= 0 ? ordered[anchorIdx]?.id : undefined;
      if (isSavedRoutineDrag(event)) {
        event.preventDefault();
        const id = readSavedRoutineId(event);
        if (!id || !onDropSavedRoutine) return;
        onDropSavedRoutine(id, normalizeDaySegment(item.daySegment), anchorId, insertAt);
        return;
      }
      if (!isConceptDrag(event)) return;
      event.preventDefault();
      const payload = readDropPayload(event);
      if (!payload) return;
      onDropConcept(payload, normalizeDaySegment(item.daySegment), anchorId, insertAt);
    },
    [ordered, onDropConcept, onDropSavedRoutine],
  );

  const handleDropOnGap = useCallback(
    (event: React.DragEvent, gap: GapRow) => {
      if (isSavedRoutineDrag(event)) {
        event.preventDefault();
        const id = readSavedRoutineId(event);
        if (!id || !onDropSavedRoutine) return;
        const before = ordered[gap.insertAt - 1];
        const seg = before ? normalizeDaySegment(before.daySegment) : "morning";
        onDropSavedRoutine(id, seg, before?.id, gap.insertAt);
        return;
      }
      if (!isConceptDrag(event)) return;
      event.preventDefault();
      const payload = readDropPayload(event);
      if (!payload) return;
      const before = ordered[gap.insertAt - 1];
      const seg = before ? normalizeDaySegment(before.daySegment) : "morning";
      onDropConcept(payload, seg, before?.id, gap.insertAt);
    },
    [ordered, onDropConcept, onDropSavedRoutine],
  );

  const activeDragItem = useMemo(
    () => (activeDragId ? ordered.find((it) => it.id === activeDragId) ?? null : null),
    [activeDragId, ordered],
  );

  // dnd-kit needs the registered ID set to exactly mirror what is actually
  // rendered. Completed items are hidden by the render loop (they live in
  // the "Heute erledigt" drawer), so we must drop them here too — otherwise
  // `over.id` resolves to a non-rendered node and the first visible row
  // can't be swapped with the second.
  const sortableIds = useMemo(
    () =>
      waterfall
        .filter(
          (n): n is WaterfallRow =>
            n.kind === "item" && n.item.status !== "completed",
        )
        .map((n) => n.item.id),
    [waterfall],
  );


  // V2 "Zu jetzt ↓" — insertion index for the inline Now divider. Reuses
  // the single `nowAnchorResolution` above so anchor + divider never disagree.
  const nowDividerInsertIndex = nowAnchorResolution.index;

  // Hoisted above the render loop so it's computed once, not per row.
  // Render-only past styling. Pure helper enforces:
  //  - completed → past
  //  - fixed (pinned) with computedEnd < now → past
  //  - flexible uncompleted → NEVER past (Holiday-Queue fix)
  const pastNowMin =
    isLive && dayClass === "today" ? effectiveNowMin : null;

  const editor = (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
        <div className="space-y-1.5">
          {waterfall.map((node, i) => {
            // Domain B: completed items NEVER render inline — they live in the
            // "Heute erledigt" drawer. The engine still sees them so Zone-1
            // stays time-anchored (Domain C "freeze the past").
            if (node.kind === "item" && node.item.status === "completed") {
              return null;
            }
            const dividerBefore = i === nowDividerInsertIndex ? (
              <NowDivider key={`now-divider-${i}`} />
            ) : null;
            const isPastRender =
              node.kind === "item" ? rowIsVisuallyPast(node, pastNowMin) : false;
            const rendered = node.kind === "gap" ? (
              <GapBlock
                key={`gap-${i}-${node.start}`}
                gap={node}
                onFillGap={onFillGap}
                onDrop={handleDropOnGap}
              />
            ) : node.item.isRoutine ? (
              <RoutineRow
                key={node.item.id}
                row={node}
                children={childrenByParent.get(node.item.id) ?? []}
                onOpen={() => setOpenRoutineId(node.item.id)}
                onEdit={() => setEditingItemId(node.item.id)}
                onComplete={isLive && onCompleteRoutine ? onCompleteRoutine : undefined}
                onRemove={onRemove}
                isPast={isPastRender}
                isFrozen={!!node.frozen}
                isNowAnchor={isLive && !nested && node.item.id === nowAnchorItemId}
                onDrop={(e, position) => handleDropOnRow(e, node.item, position)}
              />
            ) : (
              <SortableRow
                key={node.item.id}
                row={node}
                isLive={isLive}
                showTimer={timerMatches(node.item)}
                activeTimer={activeTimer}
                isPast={isPastRender}
                isCompleted={false}
                isFrozen={!!node.frozen}
                isNowAnchor={isLive && !nested && node.item.id === nowAnchorItemId}
                onOpen={() => setEditingItemId(node.item.id)}
                onComplete={onComplete}
                onToggleLock={onToggleLock}
                onRemove={onRemove}
                onDrop={(e, position) => handleDropOnRow(e, node.item, position)}
              />
            );
            return dividerBefore ? (
              <Fragment key={`row-${i}`}>
                {dividerBefore}
                {rendered}
              </Fragment>
            ) : rendered;
          })}
          {ordered.length === 0 ? (
            <EmptyDropZone
              label={
                nested
                  ? t("planner:queueEditor.emptyRoutine")
                  : t("planner:queueEditor.emptyDay")
              }
              onDrop={(event: React.DragEvent<HTMLDivElement>) => {
                if (isSavedRoutineDrag(event)) {
                  event.preventDefault();
                  const id = readSavedRoutineId(event);
                  if (id && onDropSavedRoutine) {
                    onDropSavedRoutine(id, "morning", undefined, 0);
                  }
                  return;
                }
                if (!isConceptDrag(event)) return;
                event.preventDefault();
                const payload = readDropPayload(event);
                if (!payload) return;
                onDropConcept(payload, "morning", undefined, 0);
              }}
            />
          ) : null}
        </div>
      </SortableContext>
      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.18, 0.67, 0.6, 1.22)" }}>
        {activeDragItem ? <DragOverlayCard item={activeDragItem} /> : null}
      </DragOverlay>
    </DndContext>
  );

  const editDrawer = (
    <Drawer
      open={!!editingItem}
      onOpenChange={(o) => {
        if (!o) setEditingItemId(null);
      }}
    >
      <DrawerContent className="flex max-h-[85dvh] flex-col overscroll-contain">
        {editingItem ? (
          <>
            <div
              className={cn(
                "flex shrink-0 flex-col gap-2 border-b border-border px-4 pb-4 pt-2",
                editingItem.conceptColor === "blue" && "bg-sky-100/60 dark:bg-sky-900/30",
                editingItem.conceptColor === "pink" && "bg-pink-100/60 dark:bg-pink-900/30",
                editingItem.conceptColor === "mint" && "bg-emerald-100/60 dark:bg-emerald-900/30",
                editingItem.conceptColor === "peach" && "bg-orange-100/60 dark:bg-orange-900/30",
                editingItem.conceptColor === "lavender" && "bg-violet-100/60 dark:bg-violet-900/30",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <UniversalIcon
                    source={universalSourceFromPlannerItem(editingItem)}
                    size="lg"
                    crop
                    className="!h-24 !w-24 shrink-0 rounded-2xl border border-zinc-200 bg-white dark:border-blue-700"
                  />
                  <DrawerTitle className="flex min-w-0 flex-1 items-start gap-1.5 pt-1 text-lg font-bold">
                    {editingItem.source === "ai" ? (
                      <Bot className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    ) : editingItem.source === "template" || editingItem.source === "calendar" ? (
                      <CalendarDays className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    ) : (
                      <User className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    )}
                    <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                      {editingItem.label}
                    </span>
                  </DrawerTitle>
                </div>
                <div className="shrink-0">
                {isLive ? (
                  <RowActions
                    item={editingItem}
                    onToggleLock={onToggleLock}
                    onComplete={(id) => {
                      setEditingItemId(null);
                      onComplete?.(id);
                    }}
                    onRemove={async (id) => {
                      // Phase 2 Bug 1 — await success before closing the
                      // drawer, otherwise toast.error from the parent's
                      // `wrap` flashes behind the close animation and the
                      // PO sees "nothing happened".
                      try {
                        await onRemove?.(id);
                        setEditingItemId(null);
                      } catch {
                        /* parent already toasted; keep drawer open for retry */
                      }
                    }}
                    stop={(e) => e.stopPropagation()}
                  />
                ) : onRemove ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const id = editingItem.id;
                      try {
                        await onRemove(id);
                        setEditingItemId(null);
                      } catch {
                        /* parent toasted; keep drawer open */
                      }
                    }}
                    aria-label={t("planner:queueEditor.removeFromDayAria")}
                    title={t("planner:queueEditor.removeTitle")}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 p-2 text-red-600 hover:bg-zinc-200 dark:bg-blue-950 dark:text-red-400 dark:hover:bg-blue-900"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
                </div>
              </div>
              {editingItem.aiRationale ? (
                <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs leading-snug text-primary/90">
                  <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                    {t("planner:queueEditor.aboutThisStep")}
                  </p>
                  <p className="italic">{editingItem.aiRationale}</p>
                </div>
              ) : null}
            </div>
            <div className="box-border flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-10 pt-4">
              {editingItem.isRoutine ? (
                <div className="flex w-full min-w-0 flex-col gap-3 rounded-xl border border-zinc-300 bg-zinc-100 px-3 py-3 dark:border-blue-700 dark:bg-blue-950">
                  <p className="text-sm font-semibold text-foreground">{t("planner:queueEditor.routine")}</p>
                  <label className="flex w-full min-w-0 flex-col gap-1.5 text-xs font-semibold text-foreground">
                    {t("planner:queueEditor.nameLabel")}
                    <Input
                      type="text"
                      defaultValue={editingItem.label}
                      onFocus={handleFieldFocus}
                      onBlur={(event) => {
                        const v = event.target.value.trim();
                        if (v && v !== editingItem.label) onPatch(editingItem.id, { label: v });
                      }}
                      placeholder={t("planner:queueEditor.namePlaceholder")}
                      className="box-border h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-base text-zinc-900 dark:border-blue-700 dark:bg-blue-900 dark:text-zinc-100"
                    />
                  </label>
                  <RoutineSymbolField
                    key={editingItem.id}
                    initial={editingItem.symbol ?? ""}
                    onCommit={(v) => onPatch(editingItem.id, { symbol: v })}
                  />
                  {onSaveAsToolboxRoutine ? (
                    <AsyncButton
                      onClick={async () => {
                        await onSaveAsToolboxRoutine(editingItem.id);
                      }}
                      loadingText={t("planner:queueEditor.savingText")}
                      className="mt-1 h-12 w-full bg-primary text-sm font-bold uppercase tracking-wide text-primary-foreground shadow-md hover:bg-primary/90"
                    >
                      <Layers className="h-4 w-4" />
                      {t("planner:queueEditor.saveToToolbox")}
                    </AsyncButton>
                  ) : null}
                </div>
              ) : null}
              <label className="flex w-full min-w-0 flex-col gap-1.5 text-sm font-semibold text-foreground">
                {t("planner:queueEditor.start")}
                <NumberDrawerField
                  variant="time"
                  value={editingItem.startTime ?? null}
                  onChange={(v) =>
                    onPatch(editingItem.id, { startTime: v == null || v === "" ? undefined : (v as string) })
                  }
                  triggerClassName="h-12 w-full rounded-xl border border-zinc-300 bg-zinc-100 dark:border-blue-700 dark:bg-blue-950"
                />
              </label>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-300 bg-zinc-100 px-3 py-2.5 dark:border-blue-700 dark:bg-blue-950">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{t("planner:queueEditor.pinStart")}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {t("planner:queueEditor.pinStartHelp")}
                  </p>
                </div>
                <Switch
                  checked={!!editingItem.startTimeIsFixed}
                  onCheckedChange={(checked) =>
                    onPatch(editingItem.id, { startTimeIsFixed: !!checked })
                  }
                  aria-label={t("planner:queueEditor.pinStart")}
                />
              </div>
              <label className="flex w-full min-w-0 flex-col gap-1.5 text-sm font-semibold text-foreground">
                {t("planner:queueEditor.estimatedDuration")}
                <NumberDrawerField
                  variant="duration"
                  value={editingItem.estimatedDurationMinutes ?? null}
                  onChange={(v) =>
                    onPatch(editingItem.id, {
                      estimatedDurationMinutes: v == null ? undefined : Number(v),
                    })
                  }
                  unit="Min"
                  min={0}
                  max={480}
                  step={5}
                  placeholder={t("planner:queueEditor.estimatedPlaceholder")}
                  triggerClassName="h-12 w-full rounded-xl border border-zinc-300 bg-zinc-100 dark:border-blue-700 dark:bg-blue-950"
                />
              </label>
              <label className="flex w-full min-w-0 flex-col gap-1.5 text-sm font-semibold text-foreground">
                {t("planner:queueEditor.timer")}
                <NumberDrawerField
                  variant="duration"
                  value={
                    editingItem.minDurationSeconds && editingItem.minDurationSeconds > 0
                      ? Math.floor(editingItem.minDurationSeconds / 60)
                      : null
                  }
                  onChange={(v) =>
                    onPatch(editingItem.id, {
                      minDurationSeconds: v == null ? 0 : Number(v) * 60,
                    })
                  }
                  unit="Min"
                  min={0}
                  max={240}
                  step={1}
                  placeholder={t("planner:queueEditor.timerPlaceholder")}
                  triggerClassName="h-12 w-full rounded-xl border border-zinc-300 bg-zinc-100 dark:border-blue-700 dark:bg-blue-950"
                />
              </label>
              {!nested && onConvertToRoutine && !editingItem.isRoutine && !editingItem.parentItemId ? (
                <div className="rounded-xl border border-zinc-300 bg-zinc-100 px-3 py-2.5 dark:border-blue-700 dark:bg-blue-950">
                  <p className="text-sm font-semibold text-foreground">{t("planner:queueEditor.convertHeader")}</p>
                  <p className="mb-2 text-[11px] text-muted-foreground">
                    {t("planner:queueEditor.convertHelp")}
                  </p>
                  <div className="flex gap-2">
                    {ROUTINE_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => {
                          const id = editingItem.id;
                          setEditingItemId(null);
                          onConvertToRoutine(id, color);
                          setOpenRoutineId(id);
                        }}
                        className={cn(
                          "h-8 w-8 rounded-full border border-zinc-300 ring-offset-2 transition-transform hover:scale-110",
                          ROUTINE_BG[color],
                        )}
                        aria-label={t("planner:queueEditor.convertColorAria", { color })}
                        title={t("planner:queueEditor.convertColorAria", { color })}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </DrawerContent>
    </Drawer>
  );

  const routineDrawer = !nested ? (
    <Drawer
      open={!!openRoutine}
      onOpenChange={(o) => {
        if (!o) setOpenRoutineId(null);
      }}
    >
      <DrawerContent
        className={cn(
          "flex h-[85dvh] flex-col overscroll-contain",
          openRoutine
            ? ROUTINE_BG[(openRoutine.routineColor as RoutineColor) || "blue"]
            : undefined,
        )}
      >
        {openRoutine ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Sticky header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-current/10 px-4 pt-2 pb-2">
              <DrawerTitle className="flex items-center gap-2 text-lg font-bold">
                <UniversalIcon
                  source={{ kind: "routine", symbol: openRoutine.symbol, fallbackGlyph: openRoutine.symbol }}
                  size="sm"
                  className="bg-white/40"
                />
                {openRoutine.label}
                <span className="text-xs font-normal opacity-70">{t("planner:queueEditor.routineSubtitle")}</span>
              </DrawerTitle>
              <button
                type="button"
                onClick={() => {
                  setOpenRoutineId(null);
                  setEditingItemId(openRoutine.id);
                }}
                className="rounded-full border border-current/30 px-3 py-1 text-xs font-semibold opacity-80 hover:opacity-100"
              >
                {t("planner:queueEditor.editContainer")}
              </button>
            </div>
            {/* Scrollable list (flex-1) */}
            <div
              className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-4 pt-3"
              data-vaul-no-drag
            >
              <SharedQueueEditor
                items={routineChildren}
                mode={mode}
                concepts={concepts}
                availableTags={availableTags}
                nested
                parentStartTime={openRoutineComputedStart}
                dayClass={dayClass}
                nowMin={effectiveNowMin ?? undefined}
                onReorder={(next) => {
                  const renumbered = next.map((it, idx) => ({ ...it, position: idx }));
                  onReorder([
                    ...ordered.filter((i) => i.parentItemId !== openRoutine.id),
                    ...renumbered,
                  ]);
                }}
                onPatch={onPatch}
                onRemove={onRemove}
                onDropConcept={(payload, segment, _afterId, insertAt) => {
                  onAddChild?.(openRoutine.id, {
                    conceptId: payload.conceptId,
                    label: payload.label,
                    glyph: payload.glyph,
                    tags: [],
                    defaultMinDurationSeconds: payload.defaultMinDurationSeconds ?? 0,
                    defaultEstimatedDurationMinutes: payload.defaultEstimatedDurationMinutes ?? null,
                  });
                  void segment;
                  void insertAt;
                }}
                onAddConcept={(concept) => onAddChild?.(openRoutine.id, concept)}
                onComplete={onComplete}
                onToggleLock={onToggleLock}
              />
            </div>
            {/* Sticky bottom builder bar */}
            {concepts && availableTags ? (
              <div
                className="shrink-0 border-t border-current/10 bg-background/95 px-4 py-2 backdrop-blur"
                data-vaul-no-drag
              >
                <BuilderBar
                  concepts={concepts}
                  availableTags={availableTags}
                  savedRoutines={savedRoutines}
                  onDeleteSavedRoutine={onDeleteSavedRoutine}
                  onPickConcept={(concept) => onAddChild?.(openRoutine.id, concept)}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  ) : null;

  const body = (
    <>
      {concepts && availableTags && !nested ? (
        <StickyBuilderBar
          concepts={concepts}
          availableTags={availableTags}
          savedRoutines={savedRoutines}
          onDeleteSavedRoutine={onDeleteSavedRoutine}
          onPick={onAddConcept}
        />
      ) : null}
      <div className={cn(!nested && "mt-1")}>{editor}</div>
      {editDrawer}
      {routineDrawer}
      {isLive && !nested ? <JumpToNowChip /> : null}
    </>
  );

  if (theme === "blue") {
    return <div className="theme-blue text-foreground">{body}</div>;
  }
  return body;
}

function SortableRow({
  row,
  isLive,
  showTimer,
  activeTimer,
  isPast = false,
  isCompleted = false,
  isFrozen = false,
  isNowAnchor = false,
  onOpen,
  onComplete,
  onToggleLock,
  onRemove,
  onDrop,
}: {
  row: WaterfallRow;
  isLive: boolean;
  showTimer: boolean;
  activeTimer?: ActiveTimerSnapshot | null;
  isPast?: boolean;
  isCompleted?: boolean;
  isFrozen?: boolean;
  isNowAnchor?: boolean;
  onOpen: () => void;
  onComplete?: (id: string) => void;
  onToggleLock?: (id: string, next: boolean) => void;
  onRemove?: (id: string) => Promise<unknown> | void;
  onDrop: (e: React.DragEvent, position: "before" | "after") => void;
}) {
  const { t } = useTranslation(["planner"]);
  const item = row.item;
  // Frozen Zone-1 rows are non-sortable: dnd-kit attribute set still works,
  // but we disable drag/drop visually and block listeners.
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: isFrozen,
  });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  const [dropEdge, setDropEdge] = useState<"before" | "after" | null>(null);
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  function edgeFromEvent(e: React.DragEvent): "before" | "after" {
    const rect = e.currentTarget.getBoundingClientRect();
    return e.clientY < rect.top + rect.height / 2 ? "before" : "after";
  }
  return (
    <div
      ref={setNodeRef}
      style={style}
      data-vaul-no-drag
      data-planner-row-id={row.item.id}
      data-now-anchor={isNowAnchor ? "true" : undefined}
      className={cn(
        "min-w-0 transition-opacity",
        isDragging && "z-10 opacity-80",
        // QUEUE-FIRST INVARIANT: `isPast` is render-only. NEVER use it to
        // gate pointer-events, disabled, tabIndex, or listener attachment —
        // parents must keep full control (lock/complete/delete/drag) over
        // past rows; the dim is a "running behind schedule" visual cue.
        (isPast || isFrozen) && !isNowAnchor && "opacity-80",
      )}
    >

      <div className="flex items-stretch gap-1.5">
        {/* Time chip — flexible: muted "{n}m" centered; fixed: bold start + "bis HH:MM" */}
        <TimeRail row={row} />
        {/* Row body */}
        <div
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpen();
            }
          }}
          onDragOver={(event) => {
            if (!isConceptDrag(event) && !isSavedRoutineDrag(event)) return;
            if (isFrozen) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
            const next = edgeFromEvent(event);
            if (next !== dropEdge) setDropEdge(next);
          }}
          onDragLeave={() => setDropEdge(null)}
          onDrop={(e) => {
            const position = edgeFromEvent(e);
            setDropEdge(null);
            if (isFrozen) return;
            onDrop(e, position);
          }}
          style={{
            WebkitTapHighlightColor: "transparent",
            WebkitTouchCallout: "none",
          }}
          className={cn(
            "relative flex min-w-0 flex-1 cursor-pointer items-stretch overflow-hidden rounded-xl border transition-colors",
            "border-zinc-200 bg-slate-100 text-zinc-900 shadow-sm hover:bg-slate-200",
            "dark:border-blue-700 dark:bg-blue-950 dark:text-zinc-100 dark:shadow-md dark:hover:bg-blue-900",
            item.conceptColor === "blue" && "!bg-sky-100 dark:!bg-sky-900/40",
            item.conceptColor === "pink" && "!bg-pink-100 dark:!bg-pink-900/40",
            item.conceptColor === "mint" && "!bg-emerald-100 dark:!bg-emerald-900/40",
            item.conceptColor === "peach" && "!bg-orange-100 dark:!bg-orange-900/40",
            item.conceptColor === "lavender" && "!bg-violet-100 dark:!bg-violet-900/40",
            showTimer && "border-primary/70 ring-1 ring-primary/40",
            dropEdge && "ring-2 ring-primary border-primary",
            dropEdge === "before" && "shadow-[inset_0_3px_0_0_hsl(var(--primary))]",
            dropEdge === "after" && "shadow-[inset_0_-3px_0_0_hsl(var(--primary))]",
          )}
        >
          {/* Full-bleed image + drag handle (massive mobile hit area) */}
          <ImageDragHandle
            item={item}
            isFrozen={isFrozen}
            attributes={attributes}
            listeners={listeners}
            stopClick={stop}
            ariaLabel={isFrozen ? undefined : t("planner:queueEditor.dragReorderAria")}
          />

          {/* Title + badges */}
          <div className="flex min-h-[64px] min-w-0 flex-1 items-center gap-1.5 px-2 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-base font-bold">{item.label}</p>
                {item.interestBridgeFor ? (
                  <span
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-200"
                    title={
                      item.interestTag
                        ? t("planner:queueEditor.interestBridgeTooltipNamed", { tag: item.interestTag })
                        : t("planner:queueEditor.interestBridgeTooltip")
                    }
                    aria-label={t("planner:queueEditor.interestBridgeBadge")}
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    {t("planner:queueEditor.interestBridgeBadge")}
                  </span>
                ) : null}
              </div>

            </div>
            {item.minDurationSeconds && item.minDurationSeconds > 0 ? (
              <Hourglass
                className="h-4 w-4 shrink-0 text-muted-foreground"
                aria-label={t("planner:queueEditor.timer")}
              />
            ) : null}
            {showTimer && activeTimer ? (
              <ActiveTimerCell
                startedAt={activeTimer.startedAt}
                durationSeconds={activeTimer.durationSeconds}
              />
            ) : null}
            {isLive ? (
              <RowActions
                item={item}
                onToggleLock={onToggleLock}
                onComplete={onComplete}
                onRemove={onRemove}
                stop={stop}
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Left timeline rail (w-11). v4 Queue-First contract:
 *  - Flexible rows show ONLY a muted "{n}m" duration label, no clock times.
 *  - Fixed rows show the bold start time + a small muted "bis HH:MM" below.
 */
function TimeRail({ row }: { row: WaterfallRow }) {
  const { t } = useTranslation(["planner"]);
  if (row.isFixed) {
    return (
      <div className="w-11 shrink-0 select-none border-t-2 border-foreground pr-1 pt-1 text-right tabular-nums">
        <div className="text-[11px] font-bold leading-tight text-foreground">
          {row.computedStart}
        </div>
        <div className="text-[10px] leading-tight text-muted-foreground/70">
          {t("planner:queueEditor.untilShort", { time: row.computedEnd })}
        </div>
      </div>
    );
  }
  const startMin = hhmmToMinutes(row.computedStart) ?? 0;
  const endMin = hhmmToMinutes(row.computedEnd) ?? startMin;
  const durMin = Math.max(0, endMin - startMin);
  return (
    <div className="flex w-11 shrink-0 select-none items-center justify-end pr-1 text-[11px] tabular-nums text-muted-foreground/70">
      {t("planner:queueEditor.minutesShort", { n: durMin })}
    </div>
  );
}

/**
 * Image + drag-handle slab for SortableRow. Renders the concept image
 * full-bleed with `object-cover scale-110` (cropping the source PNG's white
 * border) and fades into the card background via a right-edge mask. The
 * whole slab is the dnd-kit drag handle for mobile accessibility.
 *
 * Routine rows do NOT use this — they keep the Layers glyph on the colored
 * rail in `RoutineRow`.
 *
 * The direct `<img>` here is the one allowed exception to the "all icons
 * via UniversalIcon" rule: `ConceptIcon` hard-codes `object-contain` on its
 * image and cannot be overridden, but the Queue-First card design requires
 * `object-cover scale-110` to crop the source borders. We still consult
 * `useConceptImageMap()` so the resolved asset matches everywhere else.
 */
function ImageDragHandle({
  item,
  isFrozen,
  attributes,
  listeners,
  stopClick,
  ariaLabel,
}: {
  item: PlannerQueueItem;
  isFrozen: boolean;
  attributes: any;
  listeners: any;

  stopClick: (e: React.MouseEvent) => void;
  ariaLabel: string | undefined;
}) {
  const conceptMap = useConceptImageMap();
  const url = conceptMap.get(item.conceptId);
  return (
    <div
      {...(isFrozen ? {} : attributes)}
      {...(isFrozen ? {} : (listeners ?? {}))}
      onClick={stopClick}
      aria-label={ariaLabel}
      style={{ touchAction: isFrozen ? "auto" : "none" }}
      className={cn(
        "relative w-20 shrink-0 self-stretch select-none",
        !isFrozen && "cursor-grab active:cursor-grabbing",
      )}
    >
      <div
        className="absolute inset-0 overflow-hidden bg-slate-100 dark:bg-blue-950"
        style={{
          WebkitMaskImage:
            "linear-gradient(to right, black 60%, transparent 100%)",
          maskImage:
            "linear-gradient(to right, black 60%, transparent 100%)",
        }}
      >
        {url ? (
          <img
            src={url}
            alt=""
            draggable={false}
            className="pointer-events-none h-full w-full scale-125 select-none object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-2xl text-muted-foreground">
            {item.symbol || "□"}
          </div>
        )}
      </div>
      {!isFrozen ? (
        <span
          className="pointer-events-none absolute left-1 top-1/2 inline-flex h-6 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 shadow-md backdrop-blur-sm"
          aria-hidden="true"
        >
          <GripVertical className="h-4 w-4 text-white drop-shadow-md" />
        </span>
      ) : null}
    </div>
  );
}


function GapBlock({
  gap,
  onFillGap,
  onDrop,
}: {
  gap: GapRow;
  onFillGap?: (from: string, to: string) => void | Promise<void>;
  onDrop: (e: React.DragEvent, gap: GapRow) => void;
}) {
  const { t } = useTranslation(["planner", "live"]);
  const formatDuration = useFormatDuration();
  return (
    <div className="flex items-stretch gap-1.5">
      <div className="w-11 shrink-0 pr-1 pt-3 text-right text-[11px] tabular-nums text-muted-foreground/60">
        {gap.start}
      </div>
      <div
        onDragOver={(event) => {
          if (!isConceptDrag(event)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }}
        onDrop={(e) => onDrop(e, gap)}
        className="flex flex-1 items-center justify-between gap-3 rounded-xl border border-dashed border-muted-foreground/40 bg-muted/20 px-3 py-2.5 text-xs text-muted-foreground"
      >
        <span className="font-medium">{formatDuration(gap.durationMinutes)}</span>
        {onFillGap ? (
          <AsyncButton
            size="sm"
            variant="ghost"
            onClick={async (e) => {
              e.stopPropagation();
              await onFillGap(gap.start, gap.end);
            }}
            loadingText={t("live:gapFill.loading")}
            className="h-7 rounded-full bg-primary/10 px-3 text-[11px] font-semibold text-primary hover:bg-primary/20"
          >
            {t("planner:queueEditor.fillGap")}
          </AsyncButton>
        ) : null}
      </div>
    </div>
  );
}

function RowActions({
  item,
  onToggleLock,
  onComplete,
  onRemove,
  stop,
}: {
  item: PlannerQueueItem;
  onToggleLock?: (itemId: string, nextLocked: boolean) => void;
  onComplete?: (itemId: string) => void;
  onRemove?: (itemId: string) => Promise<unknown> | void;
  stop: (e: React.MouseEvent) => void;
}) {
  const { t } = useTranslation(["planner"]);
  const chip =
    "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:bg-blue-950 dark:text-zinc-100 dark:hover:bg-blue-900";
  return (
    <div className="flex shrink-0 items-center gap-1" onClick={stop}>
      {onToggleLock ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLock(item.id, !item.isLocked);
          }}
          aria-label={item.isLocked ? t("planner:queueEditor.unlockAria", { label: item.label }) : t("planner:queueEditor.lockAria", { label: item.label })}
          aria-pressed={item.isLocked ? true : false}
          title={item.isLocked ? t("planner:queueEditor.lockedTitle") : t("planner:queueEditor.lockToPreventTitle")}
          className={cn(chip, item.isLocked && "bg-primary/15 text-primary dark:bg-primary/25")}
        >
          {item.isLocked ? <Lock className="h-4 w-4" /> : <LockOpen className="h-4 w-4" />}
        </button>
      ) : null}
      {onComplete && item.status !== "completed" ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onComplete(item.id);
          }}
          aria-label={t("planner:queueEditor.markCompleteAria", { label: item.label })}
          title={t("planner:queueEditor.markCompleteTitle")}
          className={cn(chip, "text-emerald-600 dark:text-emerald-400")}
        >
          <Check className="h-4 w-4" />
        </button>
      ) : null}
      {onRemove ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(item.id);
          }}
          aria-label={t("planner:queueEditor.removeAria", { label: item.label })}
          title={t("planner:queueEditor.removeTitle")}
          className={cn(chip, "text-red-600 dark:text-red-400")}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

function RoutineRow({
  row,
  children,
  onOpen,
  onEdit,
  onComplete,
  onRemove,
  isPast = false,
  isFrozen = false,
  isNowAnchor = false,
  onDrop,
}: {
  row: WaterfallRow;
  children: PlannerQueueItem[];
  onOpen: () => void;
  onEdit: () => void;
  onComplete?: (itemId: string) => void;
  onRemove?: (itemId: string) => Promise<unknown> | void;
  isPast?: boolean;
  isFrozen?: boolean;
  isNowAnchor?: boolean;
  onDrop: (e: React.DragEvent, position: "before" | "after") => void;
}) {
  const { t } = useTranslation(["planner"]);
  const item = row.item;
  const color = (item.routineColor as RoutineColor) || "blue";
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: isFrozen,
  });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  const visible = children;
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  const [dropEdge, setDropEdge] = useState<"before" | "after" | null>(null);
  function edgeFromEvent(e: React.DragEvent): "before" | "after" {
    const rect = e.currentTarget.getBoundingClientRect();
    return e.clientY < rect.top + rect.height / 2 ? "before" : "after";
  }
  return (
    <div
      ref={setNodeRef}
      style={style}
      data-planner-row-id={row.item.id}
      data-now-anchor={isNowAnchor ? "true" : undefined}
      className={cn(
        "min-w-0 transition-opacity",
        isDragging && "z-10 opacity-80",
        // QUEUE-FIRST INVARIANT: render-only dim, never gates interaction.
        (isPast || isFrozen) && !isNowAnchor && "opacity-80",
      )}
    >
      <div className="flex items-stretch gap-1.5">
        <TimeRail row={row} />
        <div
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpen();
            }
          }}
          onDragOver={(event) => {
            if (!isConceptDrag(event) && !isSavedRoutineDrag(event)) return;
            if (isFrozen) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
            const next = edgeFromEvent(event);
            if (next !== dropEdge) setDropEdge(next);
          }}
          onDragLeave={() => setDropEdge(null)}
          onDrop={(e) => {
            const position = edgeFromEvent(e);
            setDropEdge(null);
            if (isFrozen) return;
            onDrop(e, position);
          }}
          style={{
            WebkitTapHighlightColor: "transparent",
            WebkitTouchCallout: "none",
          }}
          className={cn(
            "relative flex min-w-0 flex-1 cursor-pointer items-stretch overflow-hidden rounded-2xl border border-zinc-200 shadow-sm transition-colors hover:brightness-[0.98]",
            ROUTINE_BG[color],
            dropEdge && "ring-2 ring-primary border-primary",
            dropEdge === "before" && "shadow-[inset_0_3px_0_0_hsl(var(--primary))]",
            dropEdge === "after" && "shadow-[inset_0_-3px_0_0_hsl(var(--primary))]",
          )}
        >
          <div className="flex min-h-[72px] min-w-0 flex-1 flex-col gap-2 px-3 py-3">
            {/* Top row: title + actions + chevron */}
            <div className="flex min-w-0 items-center gap-2">
              <p className="min-w-0 flex-1 truncate text-base font-bold leading-tight">{item.label}</p>
              {onComplete ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onComplete(item.id);
                  }}
                  className="shrink-0 rounded-full p-1 text-emerald-700 opacity-80 hover:bg-white/60 hover:opacity-100"
                  aria-label={t("planner:queueEditor.completeRoutineAria", { label: item.label })}
                  title={t("planner:queueEditor.completeRoutineTitle")}
                >
                  <Check className="h-4 w-4" />
                </button>
              ) : null}
              {onRemove ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(item.id);
                  }}
                  className="shrink-0 rounded-full p-1 text-red-700 opacity-80 hover:bg-white/60 hover:opacity-100"
                  aria-label={t("planner:queueEditor.removeRoutineAria", { label: item.label })}
                  title={t("planner:queueEditor.removeRoutineTitle")}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
                className="shrink-0 rounded-full p-1 opacity-70 hover:bg-white/40 hover:opacity-100"
                aria-label={t("planner:queueEditor.editRoutineContainerAria")}
                title={t("planner:queueEditor.editRoutineContainerAria")}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            {/* Bottom row: single-line filmstrip with grip overlay + right-fade mask */}
            <div className="relative -mx-3">
              {/* Grip overlay — mirrors standard SortableRow dark-pill 6-dot grip */}
              <div
                {...(isFrozen ? {} : attributes)}
                {...(isFrozen ? {} : listeners)}
                onClick={stop}
                aria-label={isFrozen ? undefined : t("planner:queueEditor.dragReorderAria")}
                style={{ touchAction: isFrozen ? "auto" : "none" }}
                className={cn(
                  "absolute left-1 top-1/2 z-10 -translate-y-1/2 select-none",
                  !isFrozen && "cursor-grab active:cursor-grabbing",
                )}
              >
                {!isFrozen ? (
                  <span
                    className="pointer-events-none inline-flex h-6 w-5 items-center justify-center rounded-full bg-black/35 shadow-md backdrop-blur-sm"
                    aria-hidden="true"
                  >
                    <GripVertical className="h-4 w-4 text-white drop-shadow-md" />
                  </span>
                ) : null}
              </div>
              <div
                className="flex w-full flex-nowrap items-center gap-1.5 overflow-hidden [mask-image:linear-gradient(to_right,black_75%,transparent_100%)]"
              >
                {visible.length === 0 ? (
                  <span className="pl-3 text-[11px] opacity-60">{t("planner:queueEditor.emptyTapAdd")}</span>
                ) : (
                  visible.map((c) => (
                    <div
                      key={c.id}
                      className="!p-0 shrink-0 overflow-hidden rounded-lg bg-white/70 shadow-sm"
                    >
                      <UniversalIcon
                        source={universalSourceFromPlannerItem(c)}
                        size="sm"
                        crop
                        className="!h-14 !w-14 !p-0 bg-transparent shadow-none"
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}

/**
 * Holds optimistic local state for the routine "Symbol" picker so the trigger
 * AND the live UniversalIcon preview repaint instantly when the user picks an
 * icon — without waiting for the parent's onPatch round-trip. Keyed by the
 * editing item id so reopening the drawer for a different routine resets state.
 */
function RoutineSymbolField({
  initial,
  onCommit,
}: {
  initial: string;
  onCommit: (next: string) => void;
}) {
  const { t } = useTranslation(["planner"]);
  const [value, setValue] = useState(initial);
  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5 text-xs font-semibold text-foreground">
      {t("planner:queueEditor.symbolLabel")}
      <div className="flex items-center gap-3">
        <IconPickerDrawer
          value={value}
          onChange={(v) => {
            const next = v || "sun";
            setValue(next);
            onCommit(next);
          }}
          title={t("planner:queueEditor.symbolPickerForRoutine")}
        />
        <UniversalIcon
          source={{ kind: "routine", symbol: value, fallbackGlyph: value }}
          size="md"
          className="bg-muted"
        />
      </div>
    </div>
  );
}

/**
 * Visible drop target for empty days / empty routines. Without this, dropping
 * a concept onto a freshly-created empty routine had nowhere to land — the
 * row's onDrop handlers only existed on populated rows.
 */
function EmptyDropZone({
  label,
  onDrop,
}: {
  label: string;
  onDrop: (event: React.DragEvent<HTMLDivElement>) => void;
}) {
  const [isOver, setIsOver] = useState(false);
  const { t } = useTranslation(["planner"]);
  return (
    <div
      onDragOver={(event) => {
        if (!isConceptDrag(event) && !isSavedRoutineDrag(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        if (!isOver) setIsOver(true);
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={(event) => {
        setIsOver(false);
        onDrop(event);
      }}
      className={cn(
        "mx-auto my-3 flex w-full flex-1 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-10 text-center transition-all",
        "min-h-[180px]",
        isOver
          ? "scale-[1.01] border-primary bg-primary/10 text-primary shadow-inner"
          : "border-muted-foreground/30 bg-muted/30 text-muted-foreground hover:border-muted-foreground/50 hover:bg-muted/50",
      )}
    >
      <div
        className={cn(
          "flex h-12 w-12 items-center justify-center rounded-full transition-colors",
          isOver ? "bg-primary/20" : "bg-muted",
        )}
      >
        <ArrowDown
          className={cn(
            "h-6 w-6 transition-transform",
            isOver ? "translate-y-0.5 text-primary" : "text-muted-foreground",
          )}
          aria-hidden
        />
      </div>
      <p className="text-sm font-semibold">{label}</p>
      <p className="text-[11px] opacity-75">
        {t("planner:queueEditor.emptyHint", {
          defaultValue: "Drag an activity from the toolbox above",
        })}
      </p>
    </div>
  );
}

/**
 * NowDivider — inline "Zu jetzt ↓" marker rendered between the last past
 * row and the first upcoming row. Doubles as a scroll target for the
 * floating JumpToNowChip via `data-now-divider="true"`.
 *
 * QUEUE-FIRST INVARIANT: this is render-only. It does not gate, hide, or
 * disable anything — past rows above it remain fully mutable by parents.
 */
function NowDivider() {
  const { t } = useTranslation(["planner"]);
  return (
    <div
      data-now-divider="true"
      data-now-anchor="true"
      className="my-1 flex items-center gap-2 px-2"
      aria-label={t("planner:nowLine.jumpAria", { defaultValue: "Now" })}
    >
      <div className="h-px flex-1 bg-primary/40" />
      <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 text-[11px] font-semibold text-primary ring-1 ring-primary/30">
        <Clock className="h-3 w-3" aria-hidden />
        {t("planner:nowLine.jumpLabel", { defaultValue: "Jump to now" })}
        <ArrowDown className="h-3 w-3" aria-hidden />
      </div>
      <div className="h-px flex-1 bg-primary/40" />
    </div>
  );
}

/**
 * DragOverlayCard — tactile "lifted" preview rendered by dnd-kit DragOverlay
 * while a sortable row is mid-drag. Scales up + strong shadow so the row feels
 * physically picked up off the screen. Mirrors SortableRow / RoutineRow visuals
 * but renders portal-side so it's never clipped by overflow:hidden ancestors.
 */
function DragOverlayCard({ item }: { item: PlannerQueueItem }) {
  const isRoutine = item.isRoutine;
  const color = (item.routineColor as RoutineColor) || "blue";
  return (
    <div
      className={cn(
        "pointer-events-none flex min-w-0 items-center gap-2 overflow-hidden rounded-2xl border border-zinc-200 px-3 py-3 shadow-2xl ring-1 ring-black/5",
        "scale-105 transition-transform",
        isRoutine ? ROUTINE_BG[color] : "bg-white dark:bg-blue-900",
      )}
      style={{ minHeight: 64, maxWidth: 420 }}
    >
      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-white/70">
        <UniversalIcon source={universalSourceFromPlannerItem(item)} size="md" className="!h-10 !w-10" />
      </div>
      <p className="truncate text-base font-bold text-zinc-900 dark:text-zinc-100">{item.label}</p>
    </div>
  );
}

