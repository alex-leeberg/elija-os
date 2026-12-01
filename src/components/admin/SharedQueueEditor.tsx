import { toast } from "sonner";
import { useBedtimeConceptIds } from "@/hooks/useBedtimeConceptIds";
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
 *          cards with a Bear "Fill gap" button wired to onFillGap.
 *
 * Drawer adds two new controls (Phase 2):
 *   - "Estimated duration (min)" — patches estimatedDurationMinutes
 *   - "Pin start time" toggle    — patches startTimeIsFixed
 */
import { pickNightAnchor } from "@elija-os/core/kid/nightAnchor";
import { nightStartNeedsConfirm } from "@elija-os/core/kid/nightMode";
import { berlinHHMM as berlinHHMMNow } from "@/lib/time/berlinNow";
import { LocalizedLabel } from "@/components/i18n/LocalizedLabel";
import { ParentTalkDrawer } from "@/components/live/ParentTalkDrawer";
import { useParentTalkDrawer } from "@/lib/live/useParentTalkDrawer";
import { MessageCircle as MessageCircleIcon, RotateCcw } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { movePlannedItemFn, syncRoutineFromDayItemFn } from "@/server/plannerSync.functions";
import { elijaDayKey as todayPlanKey } from "@/lib/time/berlinNow";
import { toast as moveToast } from "sonner";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  type DragStartEvent,
  type DraggableAttributes,
  type DraggableSyntheticListeners,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  Bot,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  GripVertical,
  Info,
  Layers,
  Loader2,
  Lock,
  Moon,
  Focus,
  LockOpen,
  Hand,
  Pencil,
  Plus,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useId,
  useMemo,
  useRef,
  useState,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { WishPromiseDrawer } from "@/components/live/WishPromiseDrawer";
import { Hourglass as HourglassIcon, Timer as TimerIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion } from "framer-motion";

import { JumpToNowChip } from "@/components/admin/JumpToNowChip";
import {
  readToolboxCollapsed,
  scrollParentOf,
  writeToolboxCollapsed,
  type ToolboxScope,
} from "@/lib/admin/toolboxCollapse";

import {
  berlinHHMM,
  berlinMinutesOfDay,
  berlinMinutesSinceMidnight,
  hhmmToMinutes,
} from "@/lib/time/berlinNow";
import { useConceptImageMap } from "@/lib/symbols/useConceptImageMap";
import { useKeyboardInset } from "@/hooks/use-keyboard-inset";

import {
  BuilderBar,
  BUILDER_DRAG_MIME,
  type BuilderConcept,
  type ToolboxDragData,
} from "@/components/admin/BuilderBar";
import {
  dropTargetForEdge,
  edgeFromRects,
  resolveDropRowId,
  topLevelRowIds,
} from "@elija-os/core/planner/dropInsert";
import {
  advanceLiveInsertTarget,
  clampInsertTargetToNow,
  createLiveInsertTargetAfter,
  createNowInsertTarget,
  createSerialInsertQueue,
  liveInsertWriteTarget,
  shouldMagnetSnap,
  type LiveInsertTarget,
} from "@elija-os/core/planner/liveInsertTarget";
import { UniversalIcon, universalSourceFromPlannerItem } from "@/components/admin/UniversalIcon";
import { KidNightBanner } from "@/components/admin/live/KidNightBanner";
import { NightNoteButton } from "@/components/admin/live/NightNoteButton";
import { useKidNightState } from "@/hooks/useKidNightState";
import { ActiveTimerCell } from "@/components/admin/ActiveTimerCell";
import {
  ActivityEditorHost,
  prefetchActivityEditor,
} from "@/components/admin/symbols/ActivityEditorHost";
import { IconPickerDrawer } from "@/components/admin/IconPickerDrawer";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";

import type { AvailableTag } from "@/components/admin/TagFilterBar";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { normalizeDaySegment, type DaySegment } from "@/lib/planner/daySegments";
import type { PlannerQueueItem } from "@/types/elija";
import {
  computeWaterfall,
  getEstimatedDurationMinutes,
  type GapRow,
  type WaterfallRow,
} from "@/lib/planner/waterfall";
import {
  resolveNowAnchor,
  resolveTimelineVisualState,
  rowIsVisuallyPast,
} from "@/lib/planner/nowAnchor";
import {
  liveNowTargetTop,
  insertAlignScrollDelta,
  isNowDocked,
  liveRenderStartIndex,
  liveStatusSlotIndex,
  livePastPreviewIndex,
  liveSectionCounts,
  nearestInsertGap,
  resolveLiveNaviActions,
  resolveLiveNaviSections,
  shouldRevealPast,
} from "@/lib/planner/liveNavi";
import {
  CLOSED_LIVE_ROUTINE_DISCLOSURE,
  collapseLiveRoutine,
  isLiveRoutineExpanded,
  openLiveRoutine,
  updateLiveRoutineAnchor,
} from "@/lib/planner/liveRoutineDisclosure";
import {
  nowAutoScrollKey,
  nowScrollBehavior,
  shouldAutoScrollToNow,
  shouldCorrectAutoScroll,
  shouldMagnetToNow,
} from "@/lib/planner/nowScroll";
import { chipClassForDelta, surfaceClassForDelta } from "@elija-os/core/energy/energyColor";
import {
  effectiveEnergyDelta,
  signedEnergyLabel,
} from "@elija-os/core/energy/impactScale";
import { energyStepV2FromDelta } from "@elija-os/core/energy/energyModelV2";
import { EnergyImpactChip } from "@/components/energy/EnergyImpactChip";
import { EnergyBookingPill } from "@/components/energy/EnergyBookingPill";
import type { KidMessage } from "@elija-os/core/kid/childMessages";
import type { DayLogChip } from "@elija-os/core/dayFeed/logChip";
import { brainPlusPlacement } from "@elija-os/core/dayFeed/brainPlusPlacement";
import { KidMessageBubbles } from "@/components/live/KidMessageBubbles";
import { DuePromiseBanner } from "@/components/live/DuePromiseBanner";
import { PlannedPromiseStrip } from "@/components/live/PlannedPromiseStrip";
import { useWishPromises } from "@/lib/kid/useWishPromises";
/** Promises of the live day, shared with every row's dock — one subscription. */
const DockPromiseContext = createContext<{ promises: ReturnType<typeof useWishPromises>; byItem: Map<string, WishPromise>; byConcept: Map<string, WishPromise>; childName?: string } | null>(null);
import { useLiveState } from "@/lib/live/liveStateContext";
import { parentFocusOpen } from "@elija-os/core/kid/focusSync";
import { RoutineOriginBadge } from "@/components/planner/RoutineOriginBadge";
import type { WishPromise } from "@elija-os/core/kid/wishPromise";
import { DayLogChips } from "@/components/live/DayLogChips";
import { BrainPlusChip } from "@/components/live/BrainPlusChip";
import type { AutoLogKind } from "@elija-os/core/autolog/prompt";

import { ItemEnergyField } from "@/components/energy/ItemEnergyField";
import { EnergyToolbarStrip } from "@/components/energy/EnergyToolbarStrip";
import { measurePrediction } from "@/lib/energy/energyLedgerStore";
import { useEnergyChip } from "@/lib/energy/useEnergyChip";
import { LiveCountPill, LiveSectionMarker } from "@/components/live/LiveSectionMarker";
import { cn } from "@/lib/utils";
import { BearBrandMark } from "@/components/branding/BearBrandMark";
import { SmartInput } from "@/components/ui/smart-input";
import { isBedtimeActivity } from "@elija-os/core/kid/nightMode";
import { RoutineMasterEditorDrawer } from "@/components/admin/RoutineLibraryPanel";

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
  onSavedRoutineChanged?: () => Promise<void> | void;

  onReorder: (items: PlannerQueueItem[]) => void;
  onPatch: (itemId: string, patch: Partial<PlannerQueueItem>) => void;
  onRemove?: (itemId: string) => Promise<unknown> | void;
  /** Protocol view: parent takes back a child veto (mis-tap) — the veto
   *  tombstone leaves the day log; the row stays deleted. */
  onClearVeto?: (itemId: string) => Promise<unknown> | void;
  /** Live: bring a ticked card back to life (undo complete). */
  onUndoComplete?: (itemId: string) => Promise<unknown> | void;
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
  onInsertConcept?: (concept: BuilderConcept, target: LiveInsertTarget) => Promise<boolean>;
  onInsertSavedRoutine?: (savedRoutineId: string, target: LiveInsertTarget) => Promise<boolean>;
  /** Tap-to-append for a saved routine — same instant feel as an activity. */
  onAddSavedRoutine?: (savedRoutineId: string) => Promise<unknown> | void;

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
  /** ONE DRAG MECHANIC: when a nested editor (routine drawer) shows its own
   *  toolbox, it must live INSIDE this editor's DndContext so lifting a card
   *  paints the same insert placeholder as reordering. */
  nestedBuilder?: boolean;
  /** When rendering nested children (routine drawer), the parent routine's
   *  computed start time. Passed to the waterfall engine as `dayStart` so
   *  children inherit the parent's start instead of defaulting to 06:00. */
  parentStartTime?: string;

  /** Split-Today engine hint. When "today", the editor treats rows whose
   *  stored end is in the past as frozen (Zone 1) and rejects drops on
   *  them; future-day editors should pass "future" (default). A closed
   *  history day passes "past": no now-anchor, and the name says why —
   *  it is not a future day, it is a day in stone. */
  dayClass?: "today" | "future" | "past";
  /** Berlin minutes-of-day for "now". When supplied, the nested editor
   *  inherits the parent's Split-Today boundary so children inside a
   *  routine drawer correctly ghost out for past times. */
  nowMin?: number;

  activeTimer?: ActiveTimerSnapshot | null;

  /** Plan date whose energy account rides in the sticky toolbox (plan mode). */
  energyPlanDate?: string;

  /** Protocol view: the manual energy anchor ("60 % at 14:20"), rendered
   *  inline as a pill at its position in the day. */
  energyAnchor?: { level: number; at: string; delta: number } | null;
  onUndoEnergyAnchor?: () => void;
  /** Protocol view: sentences rendered ABOVE their row, keyed by row id. */
  kidMessagesBefore?: Map<string, KidMessage[]>;
  /** Sentences from the active night, shown right under the night banner. */
  kidNightMessages?: KidMessage[];
  /** Protocol view: sentences rendered BELOW their row (veto refusals). */
  kidMessagesAfter?: Map<string, KidMessage[]>;
  /** Rendered once, right below the first visible activity (bear notes). */
  afterFirstRowSlot?: React.ReactNode;
  /** Rendered once, directly below the active Now card (bear streak guard). */
  afterNowSlot?: React.ReactNode;
  /** Rendered once between the toolbox and the first activity (plan-day bear notes). */
  beforeRowsSlot?: React.ReactNode;
  childName?: string;
  childPhotoUrl?: string | null;
  onDismissKidMessage?: (messageId: string) => void;
  /** Parent takes back the energy one Talker sentence booked. */
  onUndoKidMessageEnergy?: (messageId: string) => void;
  /** Protocol view: what the day recorded, keyed by row id (below the card). */
  dayLogByRow?: Map<string, DayLogChip[]>;
  /** Parent taps a log pill to correct or remove the entry. */
  onOpenDayLogChip?: (chip: DayLogChip) => void;
  /** Rows that carry a question: a quiet "Brain +" chip stays under the card
   *  for the whole day — answered or not. It only pulses while still open. */
  autoLogAskByRow?: Map<string, { kind: AutoLogKind; pulsing: boolean }>;
  onOpenAutoLog?: (itemId: string, kind: AutoLogKind) => void;
  /** Tapping the brain at the head of a pill row adds another entry there. */
  onAddDayLog?: (itemId: string) => void;
  /** History surface: the same feed, in stone — no toolbox, no drag, no edits. */
  readOnly?: boolean;
  renderLiveCommandBar?: (controls: { collapsed: boolean; toggle: () => void }) => ReactNode;
  /** Changes when the owning surface becomes visible again and should return to Now. */
  nowFocusRequestKey?: number;
};

/** Droppable id prefix for the empty stretches between two rows. */
const GAP_DROP_PREFIX = "gap-slot:";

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
  onPickRoutine,
  onCreateActivity,
  forceExpanded = false,

  sticky = true,
  energyPlanDate,
  energyTone = "default",
  collapseScope = "plan",
  dndEnabled = false,
  renderHeader,
}: {
  concepts: BuilderConcept[];
  availableTags: AvailableTag[];
  savedRoutines?: import("@/lib/admin/useSavedRoutines").SavedRoutine[];
  onDeleteSavedRoutine?: (id: string) => void;
  onPick?: (concept: BuilderConcept) => void;
  onPickRoutine?: (savedRoutineId: string) => Promise<unknown> | void;
  onCreateActivity?: (initialLabel: string) => void;
  forceExpanded?: boolean;

  sticky?: boolean;
  /** When set, the day's energy account rides along in the sticky bar. */
  energyPlanDate?: string;
  energyTone?: "default" | "light";
  /** Collapse memory is kept per surface so Live and Plan stay independent. */
  collapseScope?: ToolboxScope;
  /** Cards are lifted with the plan's own drag mechanic (see `body`). */
  dndEnabled?: boolean;
  renderHeader?: (controls: { collapsed: boolean; toggle: () => void }) => ReactNode;
}) {
  const { t } = useTranslation(["planner"]);
  const ref = useRef<HTMLDivElement | null>(null);
  const [collapsed, setCollapsed] = useState(collapseScope === "live");
  const forcedPreviousRef = useRef<boolean | null>(null);
  const forceWasActiveRef = useRef(false);
  // Hydration-safe: read the stored choice only after mount.
  useEffect(() => {
    const stored = readToolboxCollapsed(collapseScope);
    setCollapsed(stored);
  }, [collapseScope]);
  useEffect(() => {
    if (forceExpanded) {
      if (!forceWasActiveRef.current) forcedPreviousRef.current = collapsed;
      forceWasActiveRef.current = true;
      setCollapsed(false);
      return;
    }
    if (forceWasActiveRef.current) {
      setCollapsed(forcedPreviousRef.current ?? false);
      forcedPreviousRef.current = null;
      forceWasActiveRef.current = false;
    }
    // `collapsed` is intentionally captured only when forced mode begins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceExpanded]);

  /**
   * While the toolbox animates open/closed the rows below would slide by the
   * height delta. Instead of trusting that delta (the browser also clamps the
   * scroll position near the end of the day, which would double the shift), we
   * pin one plan row: on every resize tick we scroll by however far that row
   * drifted from where it stood when the toggle was pressed. Self-correcting,
   * so the day stays optically still.
   */
  const compensating = useRef(false);
  const anchorTop = useRef<number | null>(null);

  const anchorOf = (el: HTMLElement) =>
    (el.closest("main, body")?.querySelector("[data-planner-row-id]") as HTMLElement | null) ??
    null;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const h = el.offsetHeight;
      el.style.setProperty("--builder-bar-h", `${h}px`);
      document.documentElement.style.setProperty("--builder-bar-h", `${h}px`);
      if (compensating.current && anchorTop.current != null) {
        const anchor = anchorOf(el);
        if (anchor) {
          const delta = anchor.getBoundingClientRect().top - anchorTop.current;
          if (Math.abs(delta) >= 1) {
            const box = scrollParentOf(el);
            if (box) box.scrollTop += delta;
            else window.scrollBy(0, delta);
          }
        }
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const bodyRef = useRef<HTMLDivElement | null>(null);

  const toggle = () => {
    const el = ref.current;
    const anchor = el ? anchorOf(el) : null;
    anchorTop.current = anchor ? anchor.getBoundingClientRect().top : null;
    compensating.current = anchorTop.current != null;
    setCollapsed((prev) => {
      const next = !prev;
      writeToolboxCollapsed(collapseScope, next);
      return next;
    });
  };

  /**
   * The scroll prediction measures against the toolbox's bottom edge, so a
   * collapse silently moves that boundary. Re-measure once per state change,
   * and stop compensating the scroll position when the height animation ends —
   * a fixed timeout would also swallow unrelated resizes.
   */
  useEffect(() => {
    const frame = requestAnimationFrame(() => measurePrediction());
    const body = bodyRef.current;
    const stop = () => {
      compensating.current = false;
      measurePrediction();
    };
    body?.addEventListener("transitionend", stop);
    const guard = window.setTimeout(stop, 500);
    return () => {
      cancelAnimationFrame(frame);
      body?.removeEventListener("transitionend", stop);
      window.clearTimeout(guard);
    };
  }, [collapsed]);

  useEffect(() => {
    const pauseForTargetedScroll = () => {
      compensating.current = false;
      anchorTop.current = null;
    };
    window.addEventListener("planner-targeted-scroll", pauseForTargetedScroll);
    return () => window.removeEventListener("planner-targeted-scroll", pauseForTargetedScroll);
  }, []);

  const toolboxLabel = collapsed ? t("planner:toolbox.expand") : t("planner:toolbox.collapse");

  /**
   * The collapse control lives INSIDE the energy row (in the width of a plan
   * card's minute rail), so the collapse feature costs no vertical space of its
   * own — collapsed, the toolbox is exactly one plan-card-tall strip.
   */
  // Plan days: the collapsed toolbox opens with a clear light-blue "+" —
  // labelled "Aktivität hinzufügen" on wider screens, like Live's command bar.
  const toggleButton = collapseScope === "plan" ? (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={!collapsed}
      aria-controls="planner-toolbox-body"
      aria-label={collapsed ? t("planner:toolbox.addActivity") : toolboxLabel}
      data-plan-add-activity=""
      className={cn(
        "plan-add-button inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-full px-2.5 text-base font-semibold transition-colors md:px-4",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        !collapsed && "plan-add-button--open",
      )}
    >
      {collapsed ? <Plus className="h-5 w-5" aria-hidden="true" /> : <ChevronUp className="h-5 w-5" aria-hidden="true" />}
      <span className="hidden md:inline">{collapsed ? t("planner:toolbox.addActivity") : t("planner:toolbox.collapseShort")}</span>
    </button>
  ) : (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={!collapsed}
      aria-controls="planner-toolbox-body"
      aria-label={toolboxLabel}
      className={cn(
        "grid h-11 w-11 place-items-center rounded-full transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        collapsed
          ? "bg-primary text-primary-foreground shadow-md"
          : "bg-slate-900/5 text-slate-700 hover:bg-slate-900/10",
      )}
    >
      {collapsed ? (
        <ChevronDown className="h-5 w-5" aria-hidden="true" />
      ) : (
        <ChevronUp className="h-5 w-5" aria-hidden="true" />
      )}
    </button>
  );

  return (
    <div
      ref={ref}
      data-planner-toolbox=""
      data-toolbox-collapsed={collapsed ? "true" : "false"}
      className={cn(
        "z-40 rounded-2xl p-1.5 backdrop-blur-md",
        renderHeader
          ? "live-now-surface glass-ink ink-tokens mx-auto mt-2 w-full border border-primary/55 md:max-w-4xl"
          : "glass-slate mb-2 border border-border/50 shadow-sm",
        sticky && "sticky top-[var(--planner-sticky-top,calc(var(--admin-header-h,76px)+4px))]",
      )}
    >
      {renderHeader ? renderHeader({ collapsed, toggle }) : null}
      <div
        ref={bodyRef}
        id="planner-toolbox-body"
        className={cn(
          "grid min-w-0 transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
          collapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100",
        )}
        // `inert` keeps keyboard and screen readers out of the hidden toolbox;
        // `aria-hidden` alone still left search and cards tabbable.
        inert={collapsed}
      >
        <div className="min-h-0 overflow-hidden">
          <BuilderBar
            concepts={concepts}
            availableTags={availableTags}
            savedRoutines={savedRoutines}
            onDeleteSavedRoutine={onDeleteSavedRoutine}
            onPickConcept={onPick}
            onPickRoutine={onPickRoutine}
            onCreateActivity={onCreateActivity}
            dndEnabled={dndEnabled}
            tone={renderHeader ? "ink" : "default"}
          />
        </div>
      </div>
      {/* CONTRACT: the energy segments live at the bottom edge of the toolbox,
          directly above the plan, so the scroll prediction reads naturally.
          They stay visible when the toolbox is collapsed, and they carry the
          collapse button so no header row is needed. */}
      {!renderHeader ? (
        energyPlanDate ? (
          <EnergyToolbarStrip
            planDate={energyPlanDate}
            tone={energyTone}
            leading={toggleButton}
            className={collapsed ? undefined : "mt-1"}
          />
        ) : (
          <div className="flex min-h-11 items-center">{toggleButton}</div>
        )
      ) : null}
    </div>
  );
}

function useFormatDuration() {
  const { t } = useTranslation(["planner"]);
  return (min: number): string => {
    if (min < 60) return t("planner:queueEditor.minFree", { min });
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m === 0
      ? t("planner:queueEditor.hFree", { h })
      : t("planner:queueEditor.hMinFree", { h, min: m });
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
    onSavedRoutineChanged,
    onReorder,
    onPatch,
    onRemove,
    onClearVeto,
    onUndoComplete,
    onDropConcept,
    onDropSavedRoutine,
    onAddConcept,
    onInsertConcept,
    onInsertSavedRoutine,
    onAddSavedRoutine,

    onComplete,
    onToggleLock,
    onFillGap,
    onConvertToRoutine,
    onAddChild,
    onSaveAsToolboxRoutine,
    onCompleteRoutine,
    nested = false,
    nestedBuilder = false,
    parentStartTime,
    dayClass: dayClassProp = "future",
    nowMin: nowMinProp,
    activeTimer,
    energyPlanDate,
    energyAnchor,
    onUndoEnergyAnchor,
    kidMessagesBefore,
    kidNightMessages,
    kidMessagesAfter,
    afterFirstRowSlot,
    afterNowSlot,
    beforeRowsSlot,
    childName,
    childPhotoUrl,
    onDismissKidMessage,
    onUndoKidMessageEnergy,
    dayLogByRow,
    onOpenDayLogChip,
    autoLogAskByRow,
    onOpenAutoLog,
    onAddDayLog,
    readOnly = false,
    renderLiveCommandBar,
    nowFocusRequestKey = 0,
  } = props;

  const isLive = mode === "live";
  const isLiveDay = isLive && dayClassProp === "today";

  const editorRootId = useId();
  const editorRootRef = useRef<HTMLDivElement | null>(null);
  const reduceMotion = useReducedMotion();

  // The owning timeline books energy together with the optimistic mutation so
  // a failed write can roll both visuals back atomically.
  const onCompleteWithEnergy = onComplete;
  const onCompleteRoutineWithEnergy = onCompleteRoutine;

  const orderedByPosition = useMemo(
    () =>
      items
        .slice()
        .sort((a, b) => a.position - b.position)
        // A vetoed row is history, not schedule: it keeps its place in the
        // protocol but must not push the waterfall for the rest of the day.
        .map((item) =>
          item.vetoedAt ? { ...item, estimatedDurationMinutes: 0, minDurationSeconds: 0 } : item,
        ),
    [items],
  );

  // Optimistic local reorder: when the user drops a sortable, we paint the
  // new order instantly before the parent mutation round-trips. The effect
  // below reconciles (clears the override) once incoming `items` reflects
  // the same id sequence — or any structural change (add/remove/parent).
  const [optimisticOrderIds, setOptimisticOrderIds] = useState<string[] | null>(null);

  /** "past" is a closed history day: the engine treats it exactly like a day
   *  without a now-anchor, but callers no longer have to lie and say "future". */
  const dayClass: "today" | "future" = dayClassProp === "past" ? "future" : dayClassProp;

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
  const movePlannedItem = useServerFn(movePlannedItemFn);
  const moveLeaf = useCallback(
    async (itemId: string, beforeItemId: string | null, afterItemId: string | null) => {
      const uuid = /^[0-9a-f-]{36}$/i;
      if (!uuid.test(itemId)) return;
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("no-session");
        await movePlannedItem({
          data: {
            accessToken,
            planDate: todayPlanKey(),
            itemId,
            beforeItemId: beforeItemId && uuid.test(beforeItemId) ? beforeItemId : null,
            afterItemId: afterItemId && uuid.test(afterItemId) ? afterItemId : null,
          },
        });
      } catch (err) {
        const locked = err instanceof Error && /locked-routine|locked-past|move-closed|day-locked/.test(err.message);
        moveToast.error(
          locked
            ? t("planner:routineSteps.locked", { defaultValue: "Diese Routine ist abgeschlossen." })
            : t("planner:routineSteps.moveFailed", { defaultValue: "Verschieben hat nicht geklappt." }),
        );
      }
    },
    [movePlannedItem, t],
  );
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [insertTarget, setInsertTarget] = useState<LiveInsertTarget | null>(null);
  // Rapid inserts: taps are queued (never dropped) and shown at once as
  // pending previews; writes run strictly one after another in click order.
  const [pendingInserts, setPendingInserts] = useState<{ key: number; label: string }[]>([]);
  const insertBusy = pendingInserts.length > 0;
  const pendingInsertsRef = useRef(0);
  pendingInsertsRef.current = pendingInserts.length;
  const insertQueueRef = useRef<ReturnType<typeof createSerialInsertQueue> | null>(null);
  insertQueueRef.current ??= createSerialInsertQueue();
  const runQueuedInsert = useCallback(
    (label: string, job: () => Promise<unknown>) => {
      const key = Date.now() + Math.random();
      setPendingInserts((list) => [...list, { key, label }]);
      setInsertAnnouncement(t("planner:queueEditor.insertSaving"));
      void insertQueueRef
        .current!(job)
        .catch(() => undefined)
        .finally(() => {
          setPendingInserts((list) => {
            const next = list.filter((entry) => entry.key !== key);
            if (next.length === 0) setInsertAnnouncement(t("planner:queueEditor.insertReady"));
            return next;
          });
        });
    },
    [t],
  );
  const [insertAnnouncement, setInsertAnnouncement] = useState("");
  const [createRequest, setCreateRequest] = useState<{ key: number; label: string; target?: LiveInsertTarget | null } | null>(null);
  const [openRoutineId, setOpenRoutineId] = useState<string | null>(null);
  const [masterRoutineId, setMasterRoutineId] = useState<string | null>(null);
  const [selectedNaviItemId, setSelectedNaviItemId] = useState<string | null>(null);
  const [routineDisclosure, setRoutineDisclosure] = useState(CLOSED_LIVE_ROUTINE_DISCLOSURE);
  const keyboardInset = useKeyboardInset();

  useEffect(() => {
    if (!isLive || selectedNaviItemId == null) return;
    const closeOnScroll = () => setSelectedNaviItemId(null);
    window.addEventListener("scroll", closeOnScroll, { passive: true, capture: true });
    return () =>
      window.removeEventListener("scroll", closeOnScroll, {
        capture: true,
      } as EventListenerOptions);
  }, [isLive, selectedNaviItemId]);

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
    () => (openRoutineId ? (childrenByParent.get(openRoutineId) ?? []) : []),
    [childrenByParent, openRoutineId],
  );

  // Live "now" tracking — list-based UX (no pixel grid).
  // Recomputes every 60s so past/active fade transitions automatically.
  const [nowMinutes, setNowMinutes] = useState<number>(() => berlinMinutesSinceMidnight());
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
  const effectiveNowMin = nested ? (nowMinProp ?? null) : nowMinutes;

  const waterfall = useMemo(
    () =>
      isLive
        ? // A routine's children belong INSIDE the routine card. The live branch
          // used to map `ordered` unfiltered, so every child was also drawn as a
          // flat row — the "routine inserted multiple times" report.
          (nested ? ordered : ordered.filter((item) => !item.parentItemId)).map((item) => ({
            kind: "item" as const,
            item,
            // Live is an accounting flow, not a forecast. Fixed clock anchors
            // may still be displayed, but estimates never create order/gaps.
            computedStart: item.startTimeIsFixed && item.startTime ? item.startTime : "",
            computedEnd: item.startTimeIsFixed && item.endTime ? item.endTime : "",
            isFixed: Boolean(item.startTimeIsFixed && item.startTime),
            frozen: item.status === "completed" || Boolean(item.vetoedAt),
          }))
        : computeWaterfall(ordered, {
            flat: nested,
            dayStart: parentStartTime,
            dayClass,
            nowMin: dayClass === "today" && effectiveNowMin != null ? effectiveNowMin : undefined,
          }),
    [ordered, nested, parentStartTime, dayClass, effectiveNowMin, isLive],
  );
  const conceptEnergyById = useMemo(
    () =>
      new Map((concepts ?? []).map((concept) => [concept.conceptId, concept.energyDelta ?? null])),
    [concepts],
  );

  // Resolve the open routine's computed start time so children inherit it
  // instead of defaulting to 06:00 — fixes Bug 2 (routine child inheritance).
  const openRoutineComputedStart = useMemo(() => {
    if (!openRoutineId) return undefined;
    const row = waterfall.find((n) => n.kind === "item" && n.item.id === openRoutineId);
    return row && row.kind === "item" ? row.computedStart : openRoutine?.startTime;
  }, [openRoutineId, waterfall, openRoutine?.startTime]);

  // Anchor target + divider insertion index — single source of truth via
  // pure helper. Includes the Holiday-Queue fallback: when the unanchored
  // waterfall math ends before `now`, we anchor on the FIRST uncompleted
  // row instead of dropping to the bottom of the list.
  // See `mem://design/now-anchor-fallback` — do not "fix" this fallback.
  const nowAnchorResolution = useMemo(() => {
    if (isLive || nested || dayClass !== "today" || effectiveNowMin == null) {
      return { index: -1, itemId: null };
    }
    return resolveNowAnchor(waterfall, effectiveNowMin);
  }, [waterfall, effectiveNowMin, isLive, nested, dayClass]);

  // LIVE ANCHOR: the Live tab is an accounting flow without waterfall math, so
  // `resolveNowAnchor` cannot be used. The anchor must match exactly what the
  // kid iPad shows as active (`getActiveItem`): the row with status "active",
  // otherwise the first row that is neither completed nor vetoed.
  const liveAnchorItemId = useMemo(() => {
    if (!isLive || nested) return null;
    let firstOpen: string | null = null;
    for (const node of waterfall) {
      if (node.kind !== "item") continue;
      const item = node.item;
      if (item.status === "active") return item.id;
      if (firstOpen === null && item.status !== "completed" && !item.vetoedAt) {
        firstOpen = item.id;
      }
    }
    return firstOpen;
  }, [isLive, nested, waterfall]);

  const nowAnchorItemId = isLive ? liveAnchorItemId : nowAnchorResolution.itemId;
  useEffect(() => {
    if (!isLive || nested) return;
    const anchor = ordered.find((item) => item.id === liveAnchorItemId);
    setRoutineDisclosure((current) =>
      updateLiveRoutineAnchor(current, liveAnchorItemId ?? null, Boolean(anchor?.isRoutine)),
    );
  }, [isLive, liveAnchorItemId, nested, ordered]);
  // Now is the open bedtime card (night paused / child awake): new activities
  // go before it, so bedtime keeps waiting at the end of the day.
  const nowIsBedtime = useMemo(() => {
    if (!liveAnchorItemId) return false;
    const row = ordered.find((r) => r.id === liveAnchorItemId);
    if (!row) return false;
    const label = (concepts ?? []).find((c) => c.conceptId === row.conceptId)?.label ?? null;
    return isBedtimeActivity({ label }) || isBedtimeActivity({ label: row.label });
  }, [liveAnchorItemId, ordered, concepts]);
  useEffect(() => {
    if (!insertTarget) return;
    const afterExists = ordered.some((item) => item.id === insertTarget.afterItemId);
    const beforeExists = insertTarget.beforeItemId
      ? ordered.some((item) => item.id === insertTarget.beforeItemId)
      : false;
    if (!afterExists && !beforeExists) {
      setInsertTarget(null);
      return;
    }
    // The row follows freshly inserted activities so a batch keeps click order.
    const advanced = clampInsertTargetToNow(
      ordered,
      advanceLiveInsertTarget(ordered, insertTarget),
      isLive && !nested ? (liveAnchorItemId ?? null) : null,
      nowIsBedtime,
    );
    if (advanced !== insertTarget) setInsertTarget(advanced);
  }, [insertTarget, ordered, isLive, nested, liveAnchorItemId, nowIsBedtime]);

  /**
   * Insert mode is mirrored into a ref the moment "+" is pressed, so the Now
   * dock magnet stops before React even commits the new target.
   */
  const insertModeRef = useRef(false);
  insertModeRef.current = Boolean(insertTarget);
  /** Toolbox "+": one insert row directly after Now (the align effect jumps there). */
  const startInsertAtNow = useCallback(() => {
    if (!liveAnchorItemId) return false;
    const target = createNowInsertTarget(ordered, liveAnchorItemId, nowIsBedtime);
    if (!target) return false;
    insertModeRef.current = true;
    window.dispatchEvent(new Event("planner-insert-start"));
    setInsertTarget(target);
    return true;
  }, [ordered, liveAnchorItemId, nowIsBedtime]);
  const cancelInsert = useCallback(() => setInsertTarget(null), []);

  /* Talker wish → "queue up next": the activity the child asked for lands
     directly after Now through the same insert path as the toolbox. */
  const wishConceptByLabel = useMemo(() => {
    const norm = (v: string) => v.toLocaleLowerCase("de").replace(/[.!?„“"]/g, "").trim();
    const map = new Map<string, BuilderConcept>();
    for (const c of concepts ?? []) map.set(norm(c.label), c);
    return { map, norm };
  }, [concepts]);
  const resolveWishConcept = useCallback(
    (msg: KidMessage) => {
      /* Picture for every talker sentence that names something known: the
         recorded label first, else the object of "Ich möchte …" / "I want …". */
      const fromSentence = /^(?:ich möchte|i want(?: to)?)\s+(.+?)[.!?]*$/i.exec(msg.sentence.trim())?.[1] ?? null;
      const key = msg.label ?? fromSentence;
      if (!key) return null;
      const c = wishConceptByLabel.map.get(wishConceptByLabel.norm(key));
      return c ? { conceptId: c.conceptId, label: c.label, glyph: c.glyph } : null;
    },
    [wishConceptByLabel],
  );
  const replacementOptions = useMemo(
    () => (concepts ?? []).map((c) => ({ conceptId: c.conceptId, label: c.label, glyph: c.glyph })).sort((a, b) => a.label.localeCompare(b.label)),
    [concepts],
  );
  // One promise subscription for the whole day; each promised card gets its hourglass strip.
  const { familyId: liveFamilyId } = useLiveState();
  const wishPromises = useWishPromises(isLiveDay ? liveFamilyId : null);
  const promiseByItem = useMemo(() => {
    const m = new Map<string, WishPromise>();
    for (const p of wishPromises.list) if (p.status === "active" && p.plannedItemId) m.set(p.plannedItemId, p);
    return m;
  }, [wishPromises.list]);
  // Talker/chat hourglasses start without a card id: match them by activity until linked.
  const promiseByConcept = useMemo(() => {
    const m = new Map<string, WishPromise>();
    for (const p of wishPromises.list) if (p.status === "active" && p.kind === "timer" && !p.plannedItemId && p.conceptId && !m.has(p.conceptId)) m.set(p.conceptId, p);
    return m;
  }, [wishPromises.list]);
  const dockPromiseValue = useMemo(() => ({ promises: wishPromises, byItem: promiseByItem, byConcept: promiseByConcept, childName }), [wishPromises, promiseByItem, promiseByConcept, childName]);
  const queueWish = useCallback(
    async (wish: { conceptId: string }) => {
      const concept = (concepts ?? []).find((c) => c.conceptId === wish.conceptId);
      if (!concept || !onInsertConcept || !liveAnchorItemId) return false;
      const target = createNowInsertTarget(ordered, liveAnchorItemId, nowIsBedtime);
      if (!target) return false;
      const write = liveInsertWriteTarget(target);
      await runQueuedInsert(concept.label, () => onInsertConcept(concept, write));
      return true;
    },
    [concepts, onInsertConcept, liveAnchorItemId, ordered, runQueuedInsert, nowIsBedtime],
  );

  // ALIGN UNDER THE TOOLBOX: the sticky toolbox rides up with the page until it
  // reaches its sticky top and is still expanding right after "+", so one
  // measurement is never enough. Verify and correct until the row sits 8px
  // under the toolbox; any touch, wheel or key by the parent ends it.
  useEffect(() => {
    if (!insertTarget) return;
    let cancelled = false;
    let timer = 0;
    let corrections = 0;
    let stable = 0;
    const measure = () => {
      const root = editorRootRef.current;
      const target = root?.querySelector<HTMLElement>("[data-live-insert-slot]");
      // The toolbox is the slot's preceding sibling, not a descendant of
      // `editorRootRef`; resolve it from the shared editor document.
      const toolbox = root?.ownerDocument.querySelector<HTMLElement>("[data-planner-toolbox]");
      if (!target || !toolbox) return null;
      const box = toolbox.getBoundingClientRect();
      const stickyTop = Number.parseFloat(window.getComputedStyle(toolbox).top);
      const delta = insertAlignScrollDelta({
        slotTop: target.getBoundingClientRect().top,
        toolboxBottom: box.bottom,
        stickyGapPx: Number.isFinite(stickyTop) ? box.top - stickyTop : 0,
      });
      return { target, delta };
    };
    const scrollBy = (target: HTMLElement, delta: number, behavior: ScrollBehavior) => {
      window.dispatchEvent(new Event("planner-targeted-scroll"));
      const scroller = scrollParentOf(target);
      if (scroller) scroller.scrollTo({ top: scroller.scrollTop + delta, behavior });
      else window.scrollBy({ top: delta, behavior });
    };
    const verify = () => {
      if (cancelled) return;
      const m = measure();
      if (!m) return;
      if (shouldCorrectAutoScroll({ distancePx: m.delta, correctionCount: corrections, maxCorrections: 4, tolerancePx: 2 })) {
        corrections += 1;
        stable = 0;
        // First move glides; follow-ups only trim the remainder.
        scrollBy(m.target, m.delta, corrections === 1 ? nowScrollBehavior(Boolean(reduceMotion)) : "auto");
        timer = window.setTimeout(verify, corrections === 1 && !reduceMotion ? 420 : 120);
        return;
      }
      stable += 1;
      if (stable < 2) timer = window.setTimeout(verify, 120);
    };
    const stop = () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    timer = window.setTimeout(verify, 260);
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("keydown", stop);
    const realign = () => {
      const m = measure();
      if (!m || Math.abs(m.delta) < 2) return;
      scrollBy(m.target, m.delta, nowScrollBehavior(Boolean(reduceMotion)));
    };
    window.addEventListener("planner-insert-realign", realign);
    return () => {
      stop();
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("keydown", stop);
      window.removeEventListener("planner-insert-realign", realign);
    };
    // Every advance re-aligns, so the row keeps its reading position in a batch.
  }, [insertTarget, reduceMotion]);

  // Align Now once per day/surface after the target and cockpit have real
  // geometry. Resize observation absorbs late images/messages; any deliberate
  // user interaction ends the start correction immediately.
  const autoScrollKey = nowAutoScrollKey(mode, energyPlanDate, nowFocusRequestKey);
  const didAutoScrollKeyRef = useRef<string | null>(null);

  // FIRM START CONTRACT (see AGENTS.md): Live today opens with Now at scroll
  // position 0 because earlier rows are not rendered until the parent pulls
  // upward. No programmatic scroll-to-Now on open.
  const [pastRevealed, setPastRevealed] = useState(false);
  const revealAnchorTopRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    setPastRevealed(false);
    if (isLive && !nested) window.scrollTo({ top: 0, behavior: "auto" });
  }, [autoScrollKey, isLive, nested]);
  const revealPast = useCallback(() => {
    const episode = editorRootRef.current?.querySelector<HTMLElement>("[data-now-episode='true']");
    revealAnchorTopRef.current = episode ? episode.getBoundingClientRect().top : null;
    setPastRevealed(true);
  }, []);
  useLayoutEffect(() => {
    if (!pastRevealed || revealAnchorTopRef.current == null) return;
    const episode = editorRootRef.current?.querySelector<HTMLElement>("[data-now-episode='true']");
    const before = revealAnchorTopRef.current;
    revealAnchorTopRef.current = null;
    if (!episode) return;
    const scroller = scrollParentOf(episode);
    // Keep Now pinned while revealed rows settle (late images, iOS bounce).
    const correct = () => {
      const diff = episode.getBoundingClientRect().top - before;
      if (Math.abs(diff) < 1) return;
      if (scroller) scroller.scrollTop += diff;
      else window.scrollBy({ top: diff, behavior: "auto" });
    };
    correct();
    let stopped = false;
    const stop = () => {
      stopped = true;
    };
    const root = editorRootRef.current;
    const ro = root ? new ResizeObserver(() => !stopped && correct()) : null;
    if (root && ro) ro.observe(root);
    const onLoad = () => !stopped && correct();
    root?.addEventListener("load", onLoad, true);
    window.addEventListener("touchstart", stop, { passive: true, once: true });
    window.addEventListener("wheel", stop, { passive: true, once: true });
    const timer = window.setTimeout(stop, 1200);
    return () => {
      window.clearTimeout(timer);
      ro?.disconnect();
      root?.removeEventListener("load", onLoad, true);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("wheel", stop);
    };
  }, [pastRevealed]);

  useEffect(() => {
    if (isLive) return;
    if (
      !shouldAutoScrollToNow({
        nested,
        mode,
        dayClass,
        completedKey: didAutoScrollKeyRef.current,
        currentKey: autoScrollKey,
      })
    ) {
      return;
    }
    const root = editorRootRef.current;
    if (!root) return;
    let cancelled = false;
    let raf = 0;
    let timeout = 0;
    let correctionCount = 0;
    let stableChecks = 0;
    let resizeObserver: ResizeObserver | null = null;
    let mutationObserver: MutationObserver | null = null;

    const targetElement = () =>
      isLive
        ? nowAnchorItemId
          ? (root.querySelector<HTMLElement>("[data-now-episode='true']") ??
            root.querySelector<HTMLElement>(`[data-planner-row-id="${nowAnchorItemId}"]`))
          : null
        : root.querySelector<HTMLElement>('[data-now-divider="true"]');

    const targetDistance = (target: HTMLElement) => {
      const rect = target.getBoundingClientRect();
      if (!isLive) return rect.top + rect.height / 2 - window.innerHeight / 2;
      const sticky = document.querySelector<HTMLElement>("[data-planner-toolbox]");
      const stickyBottom = sticky?.getBoundingClientRect().bottom ?? 0;
      return rect.top - liveNowTargetTop(stickyBottom, window.innerHeight);
    };

    const moveToTarget = (target: HTMLElement) => {
      const distance = targetDistance(target);
      const scroller = scrollParentOf(target);
      if (scroller)
        scroller.scrollTo({
          top: scroller.scrollTop + distance,
          behavior: nowScrollBehavior(Boolean(reduceMotion)),
        });
      else window.scrollBy({ top: distance, behavior: nowScrollBehavior(Boolean(reduceMotion)) });
    };

    const finish = () => {
      didAutoScrollKeyRef.current = autoScrollKey;
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
    const interrupt = () => {
      if (cancelled) return;
      cancelled = true;
      finish();
      window.clearTimeout(timeout);
      if (raf) window.cancelAnimationFrame(raf);
    };
    const verify = () => {
      if (cancelled) return;
      const target = targetElement();
      if (!target) return;
      const distance = targetDistance(target);
      if (shouldCorrectAutoScroll({ distancePx: distance, correctionCount, maxCorrections: 4 })) {
        correctionCount += 1;
        stableChecks = 0;
        window.dispatchEvent(new Event("planner-targeted-scroll"));
        moveToTarget(target);
        timeout = window.setTimeout(verify, 240);
        return;
      }
      stableChecks += 1;
      if (stableChecks >= 2) finish();
      else timeout = window.setTimeout(verify, 240);
    };

    const attempt = () => {
      if (cancelled || didAutoScrollKeyRef.current === autoScrollKey) return;
      const target = targetElement();
      if (target) {
        window.dispatchEvent(new Event("planner-targeted-scroll"));
        moveToTarget(target);
        const sticky = document.querySelector<HTMLElement>("[data-planner-toolbox]");
        resizeObserver = new ResizeObserver(() => {
          window.clearTimeout(timeout);
          timeout = window.setTimeout(verify, 80);
        });
        resizeObserver.observe(target);
        if (sticky) resizeObserver.observe(sticky);
        timeout = window.setTimeout(verify, 280);
        return;
      }
    };

    mutationObserver = new MutationObserver(() => {
      if (targetElement()) {
        mutationObserver?.disconnect();
        raf = window.requestAnimationFrame(() => {
          raf = window.requestAnimationFrame(attempt);
        });
      }
    });
    mutationObserver.observe(root, { childList: true, subtree: true });
    // Only genuine navigation gestures cancel alignment. Programmatic focus
    // from onboarding/drawers must not strand the timeline in History.
    ["wheel", "touchstart", "pointerdown", "keydown"].forEach((eventName) =>
      window.addEventListener(eventName, interrupt, { capture: true, passive: true }),
    );
    raf = window.requestAnimationFrame(() => {
      raf = window.requestAnimationFrame(attempt);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      if (raf) window.cancelAnimationFrame(raf);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      ["wheel", "touchstart", "pointerdown", "keydown"].forEach((eventName) =>
        window.removeEventListener(eventName, interrupt, { capture: true } as EventListenerOptions),
      );
    };
  }, [autoScrollKey, dayClass, isLive, nested, nowAnchorItemId, reduceMotion]);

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
  /**
   * ADDING FEELS LIKE MOVING: a toolbox card is lifted with the SAME mechanic
   * that reorders rows. While it hovers, `toolboxDrop` marks the slot and a
   * placeholder row is painted there, so the drop is never a surprise.
   */
  const [toolboxDrag, setToolboxDrag] = useState<ToolboxDragData | null>(null);
  const [toolboxDrop, setToolboxDrop] = useState<{
    rowId: string | null;
    edge: "before" | "after";
  } | null>(null);

  // A sticky card away from its home: the first tap brings it home, then unfolds it there.
  const stickyHomeClick = useCallback((event: React.MouseEvent<HTMLElement>) => {
    const card = event.currentTarget;
    if (card.dataset["homeBypass"] === "1") return;
    const isNow = card.dataset["nowEpisode"] === "true";
    const home = isNow
      ? card.parentElement?.querySelector<HTMLElement>("[data-now-sentinel]")
      : card.parentElement;
    if (!home) return;
    const toolboxBottom =
      document.querySelector<HTMLElement>("[data-planner-toolbox]")?.getBoundingClientRect().bottom ?? 0;
    const away = isNow
      ? document.documentElement.dataset["liveNowStuck"] === "true"
      : home.getBoundingClientRect().top < card.getBoundingClientRect().top - 8;
    if (!away) return;
    if (isNow && (event.target as HTMLElement).closest(".live-now-talk")) return; // Talker stays a direct tap
    event.preventDefault();
    event.stopPropagation();
    const target = event.target as HTMLElement;
    let scroller: HTMLElement | null = card.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    const delta = home.getBoundingClientRect().top - toolboxBottom;
    if (scroller) scroller.scrollBy({ top: delta, behavior: "smooth" });
    else window.scrollBy({ top: delta, behavior: "smooth" });
    if (isNow) return; // the Now box unfolds by itself once it is home again
    window.setTimeout(() => {
      card.dataset["homeBypass"] = "1";
      target.click();
      delete card.dataset["homeBypass"];
    }, 450);
  }, []);

  // Docked look: toolbox and Now box read as one surface while flush.
  useEffect(() => {
    if (!isLive || nested || typeof document === "undefined") return;
    const html = document.documentElement;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const episode = editorRootRef.current?.querySelector<HTMLElement>("[data-now-episode='true']");
        const toolbox = document.querySelector<HTMLElement>("[data-planner-toolbox]");
        const docked = Boolean(
          episode &&
            toolbox &&
            isNowDocked(episode.getBoundingClientRect().top, toolbox.getBoundingClientRect().bottom),
        );
        // Scrolled past its natural place: the Now card is merely sticky, not "one unit".
        // The sentinel sits ABOVE the card, so collapsing the card never moves it;
        // hysteresis (enter 72px past, leave within 8px) stops small scrolls flickering.
        const sentinel = editorRootRef.current?.querySelector<HTMLElement>("[data-now-sentinel]");
        const wasStuck = html.dataset["liveNowStuck"] === "true";
        const offset = sentinel && toolbox
          ? toolbox.getBoundingClientRect().bottom - sentinel.getBoundingClientRect().top
          : 0;
        const stuck = Boolean(docked && sentinel && toolbox && (wasStuck ? offset > 8 : offset > 72));
        if (episode && stuck !== wasStuck) {
          if (stuck) {
            const full = episode.offsetHeight;
            html.dataset["liveNowStuck"] = "true";
            // Keep the flow space: the compact card floats, messages stay put.
            episode.style.marginBottom = `${Math.max(0, full - episode.offsetHeight)}px`;
          } else {
            episode.style.marginBottom = "";
          }
        }
        if (docked && !stuck) html.dataset["liveNowDocked"] = "true";
        else delete html.dataset["liveNowDocked"];
        if (!stuck) delete html.dataset["liveNowStuck"];
      });
    };
    measure();
    window.addEventListener("scroll", measure, { passive: true, capture: true });
    window.addEventListener("resize", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    if (editorRootRef.current) observer.observe(editorRootRef.current);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", measure, { capture: true } as EventListenerOptions);
      window.removeEventListener("resize", measure);
      delete html.dataset["liveNowDocked"];
      delete html.dataset["liveNowStuck"];
    };
  }, [isLive, nested, nowAnchorItemId]);

  // Chat-like affordance: after a manual scroll ends close to Now, settle the
  // active row in the comfortable centre. Never intervene during edits, drag,
  // insertion, targeted jumps, or the toolbox height animation.
  useEffect(() => {
    if (!isLive || nested || !nowAnchorItemId) return;
    let settleTimer = 0;
    let targetedUntil = 0;
    let cooldownUntil = 0;
    const markTargeted = () => {
      targetedUntil = Date.now() + 900;
    };
    const settle = () => {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        const root = editorRootRef.current;
        // Magnet target: the Now box docks flush under the toolbox.
        const target =
          root?.querySelector<HTMLElement>("[data-now-episode='true']") ??
          root?.querySelector<HTMLElement>(`[data-planner-row-id="${nowAnchorItemId}"]`);
        if (!target) return;
        const rect = target.getBoundingClientRect();
        const sticky = document.querySelector<HTMLElement>("[data-planner-toolbox]");
        const distancePx = rect.top - (sticky?.getBoundingClientRect().bottom ?? 0);
        const toolboxMoving = Boolean(
          insertModeRef.current || document.querySelector('[role="dialog"][data-state="open"]'),
        );
        if (
          !shouldMagnetToNow({
            distancePx,
            // Only a near-flush gap is closed; reading messages is never yanked back.
            thresholdPx: 16,
            dragging: Boolean(activeDragId || toolboxDrag || editingItemId || openRoutineId),
            toolboxMoving,
            targetedScroll: Date.now() < targetedUntil,
            cooldownElapsed: Date.now() >= cooldownUntil,
            minPx: 1,
          })
        )
          return;
        cooldownUntil = Date.now() + 1_200;
        const scroller = scrollParentOf(target);
        if (scroller)
          scroller.scrollTo({
            top: scroller.scrollTop + distancePx,
            behavior: nowScrollBehavior(Boolean(reduceMotion)),
          });
        else
          window.scrollBy({ top: distancePx, behavior: nowScrollBehavior(Boolean(reduceMotion)) });
      }, 140);
    };
    // "+" pressed: drop a dock settle that is already waiting to fire.
    const dropPending = () => window.clearTimeout(settleTimer);
    window.addEventListener("scroll", settle, { passive: true, capture: true });
    window.addEventListener("planner-targeted-scroll", markTargeted);
    window.addEventListener("planner-insert-start", dropPending);
    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener("scroll", settle, { capture: true } as EventListenerOptions);
      window.removeEventListener("planner-targeted-scroll", markTargeted);
      window.removeEventListener("planner-insert-start", dropPending);
    };
  }, [
    activeDragId,
    editingItemId,
    insertTarget,
    isLive,
    nested,
    nowAnchorItemId,
    openRoutineId,
    pastRevealed,
    reduceMotion,
    toolboxDrag,
  ]);

  const readToolboxData = (event: {
    active: { data: { current?: Record<string, unknown> | null } };
  }): ToolboxDragData | null => {
    const data = event.active.data.current as ToolboxDragData | undefined;
    return data && data.source === "toolbox" ? data : null;
  };

  // Drag and tap share one insert row: remember where it stood before a lift.
  const insertTargetRef = useRef<LiveInsertTarget | null>(null);
  insertTargetRef.current = insertTarget;
  const insertBeforeDragRef = useRef<LiveInsertTarget | null>(null);
  const handleDragStart = useCallback((event: DragStartEvent) => {
    const toolbox = readToolboxData(event);
    if (toolbox) {
      insertBeforeDragRef.current = insertTargetRef.current;
      setToolboxDrag(toolbox);
      setToolboxDrop(null);
      return;
    }
    setActiveDragId(String(event.active.id));
  }, []);

  const handleDragCancel = useCallback(() => {
    setActiveDragId(null);
    if (toolboxDrag) setInsertTarget(insertBeforeDragRef.current);
    setToolboxDrag(null);
    setToolboxDrop(null);
  }, [toolboxDrag]);

  /**
   * VISIBLE ROWS ARE THE TRUTH: `insertAt` is a top-level index (see
   * `topLevelCount` in the day timeline), so a hover over a routine child
   * resolves to the routine block itself — a new card lands before or after
   * the whole routine, never silently inside a collapsed one.
   */
  const topLevelIds = useMemo(
    () => (nested ? ordered.map((it) => it.id) : topLevelRowIds(ordered)),
    [ordered, nested],
  );
  const toTopLevelRowId = useCallback(
    (rowId: string) => (nested ? rowId : resolveDropRowId(ordered, rowId)),
    [ordered, nested],
  );

  // INSERT-ROW MAGNET: while inserting, scrolling hands the dashed row to the
  // gap nearest the reading line under the toolbox (top-level rows from Now
  // on, so never into a routine or the past); the align effect then snaps it.
  useEffect(() => {
    if (!isLive || nested || !insertTarget || !liveAnchorItemId) return;
    let timer = 0;
    let targetedUntil = Date.now() + 900;
    // Only scrolling the parent caused may move the row: list growth, late
    // images and our own realign scrolls never arm the magnet.
    let userScrolled = false;
    const armUser = () => {
      userScrolled = true;
    };
    const markTargeted = () => {
      targetedUntil = Date.now() + 900;
    };
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const armed = userScrolled && Date.now() >= targetedUntil;
        userScrolled = false;
        if (
          !shouldMagnetSnap({
            userScrolled: armed,
            pendingInserts: pendingInsertsRef.current,
            dragging: Boolean(toolboxDrag || activeDragId),
            dialogOpen: Boolean(
              editingItemId || openRoutineId || document.querySelector('[role="dialog"][data-state="open"]'),
            ),
          })
        )
          return;
        const root = editorRootRef.current;
        const toolbox = document.querySelector<HTMLElement>("[data-planner-toolbox]");
        if (!root || !toolbox) return;
        const nowTop = topLevelIds.indexOf(liveAnchorItemId);
        if (nowTop < 0) return;
        const gaps = topLevelIds.slice(nowTop).flatMap((id) => {
          // The gap after Now sits below the Danach line, so measure that edge.
          const el =
            id === liveAnchorItemId
              ? (root.querySelector<HTMLElement>("[data-live-section='after']") ??
                root.querySelector<HTMLElement>("[data-now-episode='true']"))
              : root.querySelector<HTMLElement>(`[data-planner-row-id="${id}"]`);
          return el ? [{ afterItemId: id, bottom: el.getBoundingClientRect().bottom }] : [];
        });
        const next = nearestInsertGap(gaps, toolbox.getBoundingClientRect().bottom);
        const current = insertTargetRef.current;
        if (!next || !current) return;
        if (next === current.afterItemId) {
          window.dispatchEvent(new Event("planner-insert-realign"));
          return;
        }
        const idx = topLevelIds.indexOf(next);
        setInsertTarget({ afterItemId: next, beforeItemId: topLevelIds[idx + 1] ?? null });
        try {
          navigator.vibrate?.(8);
        } catch {
          /* no haptics */
        }
      }, 160);
    };
    window.addEventListener("scroll", settle, { passive: true, capture: true });
    window.addEventListener("planner-targeted-scroll", markTargeted);
    window.addEventListener("touchmove", armUser, { passive: true });
    window.addEventListener("wheel", armUser, { passive: true });
    window.addEventListener("keydown", armUser);
    return () => {
      window.removeEventListener("touchmove", armUser);
      window.removeEventListener("wheel", armUser);
      window.removeEventListener("keydown", armUser);
      window.clearTimeout(timer);
      window.removeEventListener("scroll", settle, { capture: true } as EventListenerOptions);
      window.removeEventListener("planner-targeted-scroll", markTargeted);
    };
  }, [
    activeDragId,
    editingItemId,
    insertTarget,
    isLive,
    liveAnchorItemId,
    nested,
    openRoutineId,
    toolboxDrag,
    topLevelIds,
  ]);

  /** Follows the lifted toolbox card and remembers which slot it points at. */
  const trackToolboxSlot = useCallback(
    (event: DragMoveEvent | DragOverEvent) => {
      if (!readToolboxData(event)) return;
      const over = event.over;
      if (!over) {
        setToolboxDrop({ rowId: null, edge: "after" });
        return;
      }
      const overId = String(over.id);
      if (overId.startsWith(GAP_DROP_PREFIX)) {
        setToolboxDrop({ rowId: overId, edge: "before" });
        return;
      }
      const rowId = toTopLevelRowId(overId);
      const frozenRow = ordered.find(
        (it) => it.id === rowId && (it.status === "completed" || !!it.vetoedAt),
      );
      if (frozenRow) return;
      const activeRect = event.active.rect.current.translated ?? event.active.rect.current.initial;
      const activeCenterY = activeRect ? activeRect.top + activeRect.height / 2 : over.rect.top;
      setToolboxDrop({
        rowId,
        edge: edgeFromRects(activeCenterY, { top: over.rect.top, height: over.rect.height }),
      });
    },
    [ordered, toTopLevelRowId],
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveDragId(null);
      const toolbox = readToolboxData(event);
      if (toolbox) {
        const slot = toolboxDrop;
        setToolboxDrag(null);
        setToolboxDrop(null);
        if (!slot) {
          setInsertTarget(insertBeforeDragRef.current);
          return;
        }
        // A gap already knows its index in the day list.
        const gapAt = slot.rowId?.startsWith(GAP_DROP_PREFIX)
          ? Number(slot.rowId.slice(GAP_DROP_PREFIX.length))
          : null;
        const target =
          gapAt != null && Number.isFinite(gapAt)
            ? {
                insertAt: Math.max(0, Math.min(gapAt, topLevelIds.length)),
                afterItemId: gapAt > 0 ? topLevelIds[gapAt - 1] : undefined,
              }
            : dropTargetForEdge(
                topLevelIds,
                slot.rowId ? toTopLevelRowId(slot.rowId) : null,
                slot.edge,
              );
        const anchorRow = target.afterItemId
          ? ordered.find((it) => it.id === target.afterItemId)
          : undefined;
        const segment = anchorRow ? normalizeDaySegment(anchorRow.daySegment) : "morning";
        if (isLive && !nested) {
          // The insert row stays where the card landed, ready for the next one.
          const nowTop = liveAnchorItemId ? topLevelIds.indexOf(liveAnchorItemId) : -1;
          const after = target.insertAt - 1;
          // Live never writes into the past: a drop before Now does nothing.
          if (nowTop >= 0 && after < nowTop) {
            setInsertTarget(insertBeforeDragRef.current);
            return;
          }
          setInsertTarget(
            nowTop >= 0 && after >= nowTop
              ? { afterItemId: topLevelIds[after], beforeItemId: topLevelIds[target.insertAt] ?? null }
              : insertBeforeDragRef.current,
          );
        }
        if (toolbox.kind === "routine") {
          onDropSavedRoutine?.(toolbox.routineId, segment, target.afterItemId, target.insertAt);
          return;
        }
        const concept = toolbox.concept;
        onDropConcept(
          {
            conceptId: concept.conceptId,
            label: concept.label,
            glyph: concept.glyph,
            defaultMinDurationSeconds: concept.defaultMinDurationSeconds,
            defaultEstimatedDurationMinutes: concept.defaultEstimatedDurationMinutes ?? null,
          },
          segment,
          target.afterItemId,
          target.insertAt,
        );
        return;
      }
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      // Routine steps (Live): one server move that also decides membership —
      // a step can leave its routine or a row can join an open one.
      const activeRow = ordered.find((it) => it.id === active.id);
      const overRow = ordered.find((it) => it.id === over.id);
      if (isLive && (activeRow?.parentItemId || overRow?.parentItemId)) {
        const rect = active.rect.current.translated;
        const centre = rect ? rect.top + rect.height / 2 : 0;
        const edge = centre < over.rect.top + over.rect.height / 2 ? "before" : "after";
        void moveLeaf(String(active.id), edge === "before" ? String(over.id) : null, edge === "after" ? String(over.id) : null);
        return;
      }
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
    [
      ordered,
      onReorder,
      moveLeaf,
      onDropConcept,
      onDropSavedRoutine,
      toolboxDrop,
      topLevelIds,
      toTopLevelRowId,
      isLive,
      nested,
      liveAnchorItemId,
    ],
  );

  const handleDropOnRow = useCallback(
    (event: React.DragEvent, item: PlannerQueueItem, position: "before" | "after") => {
      const idx = ordered.findIndex((it) => it.id === item.id);
      const insertAt = idx >= 0 ? idx + (position === "after" ? 1 : 0) : ordered.length;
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
    () => (activeDragId ? (ordered.find((it) => it.id === activeDragId) ?? null) : null),
    [activeDragId, ordered],
  );

  // dnd-kit needs the registered ID set to exactly mirror what is actually
  // rendered. Since the live plan became a PROTOCOL, completed and vetoed rows
  // render inline too — they stay registered but are drag-disabled (frozen)
  // so `over.id` always resolves to a real node.
  const sortableIds = useMemo(
    () => waterfall.filter((n): n is WaterfallRow => n.kind === "item").map((n) => n.item.id),
    [waterfall],
  );

  // V2 "Zu jetzt ↓" — insertion index for the inline Now divider. Reuses
  // the single `nowAnchorResolution` above so anchor + divider never disagree.
  const nowDividerInsertIndex = isLive || dayClassProp === "past" ? -1 : nowAnchorResolution.index;

  // PROTOCOL: a manual energy tap is an observation with a timestamp. It gets
  // its own inline pill at the point of the day where it happened, so the big
  // bar and the row chips are explainable ("set to 60 % at 14:20").
  const anchorPill = useMemo(() => {
    if (!energyAnchor) return null;
    const at = new Date(energyAnchor.at);
    if (Number.isNaN(at.getTime())) return null;
    return {
      hhmm: berlinHHMM(at),
      minutes: berlinMinutesOfDay(at),
      level: energyAnchor.level,
      delta: energyAnchor.delta,
    };
  }, [energyAnchor]);

  const anchorInsertIndex = useMemo(() => {
    if (!anchorPill) return -1;
    const idx = waterfall.findIndex(
      (node) =>
        node.kind === "item" && (hhmmToMinutes(node.computedStart) ?? 0) >= anchorPill.minutes,
    );
    return idx === -1 ? waterfall.length : idx;
  }, [anchorPill, waterfall]);

  // Hoisted above the render loop so it's computed once, not per row.
  // Render-only past styling. Pure helper enforces:
  //  - completed → past
  //  - fixed (pinned) with computedEnd < now → past
  //  - flexible uncompleted → NEVER past (Holiday-Queue fix)
  const pastNowMin = isLiveDay ? effectiveNowMin : null;
  const liveSections = useMemo(
    () =>
      resolveLiveNaviSections(
        waterfall
          .filter((node): node is WaterfallRow => node.kind === "item")
          .map((node) => node.item.id),
        nowAnchorItemId,
      ),
    [waterfall, nowAnchorItemId],
  );
  const nowNodeIndex = useMemo(
    () => waterfall.findIndex((node) => node.kind === "item" && node.item.id === nowAnchorItemId),
    [waterfall, nowAnchorItemId],
  );
  const liveStartIndex = liveRenderStartIndex({
    liveToday: isLiveDay,
    nested,
    revealed: pastRevealed,
    nowNodeIndex,
  });
  const livePastHidden = liveStartIndex > 0;
  const firstSlotIndex = afterFirstRowSlot
    ? // Fixed under the day's first activity ("Aufstehen") — PO 2026-11-19.
      liveStatusSlotIndex({
        liveToday: isLiveDay,
        nested,
        nowNodeIndex,
        firstItemIndex: waterfall.findIndex((node) => node.kind === "item"),
      })
    : -1;
  // The night banner + night sentences hang under the day's bedtime card;
  // without one (e.g. after the 03:00 rollover) they stay at the top.
  const nightBannerPhase = useKidNightState().banner;
  const bedtimeRowId = useMemo(() => {
    if (!isLiveDay || nested) return null;
    // Morning after the night: the banner opens the day at the very top,
    // never under tonight's bedtime card at the bottom.
    if (nightBannerPhase === "morning") return null;
    const labelOf = new Map((concepts ?? []).map((c) => [c.conceptId, c.label]));
    const rows = waterfall.flatMap((node) => {
      if (node.kind !== "item") return [];
      const label = labelOf.get(node.item.conceptId as string) ?? null;
      const isBedtime = isBedtimeActivity({ label }) || isBedtimeActivity({ label: node.item.label });
      return [{ id: node.item.id, isBedtime, closed: node.item.status === "completed" || Boolean(node.item.vetoedAt) }];
    });
    return pickNightAnchor(rows);
  }, [isLiveDay, nested, concepts, waterfall, nightBannerPhase]);
  // Night pause quick action: one activity right before the open bedtime card
  // (else after Now) via the normal serial Live insert.
  const insertBeforeBedtime = useCallback(
    async (conceptId: string) => {
      const concept = (concepts ?? []).find((c) => c.conceptId === conceptId);
      if (!concept || !onInsertConcept) return false;
      const target = bedtimeRowId
        ? { afterItemId: "", beforeItemId: bedtimeRowId }
        : liveAnchorItemId
          ? createNowInsertTarget(ordered, liveAnchorItemId, nowIsBedtime)
          : null;
      if (!target) return false;
      await runQueuedInsert(concept.label, () => onInsertConcept(concept, liveInsertWriteTarget(target)));
      return true;
    },
    [concepts, onInsertConcept, bedtimeRowId, liveAnchorItemId, ordered, runQueuedInsert],
  );
  const nightBlock = isLiveDay && !nested ? (
    <>
      <KidNightBanner concepts={concepts} itemId={bedtimeRowId} onQuickInsert={onInsertConcept ? insertBeforeBedtime : undefined} />
      {kidNightMessages?.length ? (
        <div className="mb-3">
          <KidMessageBubbles
            messages={kidNightMessages}
            childName={childName}
            childPhotoUrl={childPhotoUrl}
            onDismiss={onDismissKidMessage}
            onUndoEnergy={onUndoKidMessageEnergy}
            resolveWishConcept={resolveWishConcept}
            onQueueWish={isLiveDay && !readOnly && onInsertConcept ? queueWish : undefined}
            replacementOptions={replacementOptions}
          />
        </div>
      ) : null}
    </>
  ) : null;
  const pastPreviewIndex = livePastHidden && isLive && !nested
    ? livePastPreviewIndex(waterfall as never, liveStartIndex)
    : -1;
  let pastPreviewCard: ReactNode = null;
  const liveCounts = useMemo(
    () => liveSectionCounts(ordered, isLiveDay && !nested ? nowAnchorItemId : null),
    [ordered, isLiveDay, nested, nowAnchorItemId],
  );

  const editor = (
    <>
      <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
        <div className="space-y-1.5">
          {waterfall.map((node, i) => {
            if (i < liveStartIndex && i !== pastPreviewIndex) return null;
            // PROTOCOL CONTRACT: the live plan is the day's record. Completed
            // and vetoed rows STAY in the list (greyed, ticked / veto-pilled)
            // instead of vanishing into a drawer — a parent must be able to
            // read the whole day top-down, including what did not happen.
            const isCompletedRow = node.kind === "item" && node.item.status === "completed";
            const isVetoedRow = node.kind === "item" && !!node.item.vetoedAt;
            const isNowRow =
              node.kind === "item" && isLiveDay && !nested && node.item.id === nowAnchorItemId;
            const liveItemIndex = node.kind === "item" ? sortableIds.indexOf(node.item.id) : -1;
            const liveBefore = isLive && liveItemIndex === liveSections.beforeNowIndex;
            const liveAfter = isLive && liveItemIndex === liveSections.afterNowIndex;
            const dividerBefore =
              i === nowDividerInsertIndex ? <NowDivider key={`now-divider-${i}`} /> : null;
            const anchorBefore =
              anchorPill && i === anchorInsertIndex ? (
                <EnergyAnchorPill
                  key={`energy-anchor-${i}`}
                  time={anchorPill.hhmm}
                  level={anchorPill.level}
                  delta={anchorPill.delta}
                  onUndo={onUndoEnergyAnchor}
                />
              ) : null;
            const isPastRender = node.kind === "item" ? rowIsVisuallyPast(node, pastNowMin) : false;
            const messagesBefore =
              node.kind === "item" ? (kidMessagesBefore?.get(node.item.id) ?? []) : [];
            const messagesAfter =
              node.kind === "item" ? (kidMessagesAfter?.get(node.item.id) ?? []) : [];
            const firstSlot = i === firstSlotIndex ? afterFirstRowSlot : null;
            const rendered =
              node.kind === "gap" ? (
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
                  naviMode={isLive}
                  selected={
                    selectedNaviItemId === node.item.id ||
                    isLiveRoutineExpanded(routineDisclosure, node.item.id)
                  }
                  expanded={isLiveRoutineExpanded(routineDisclosure, node.item.id)}
                  onSelect={() => {
                    setSelectedNaviItemId(node.item.id);
                    setRoutineDisclosure((current) => openLiveRoutine(current, node.item.id));
                  }}
                  onCollapse={() => {
                    setRoutineDisclosure((current) => collapseLiveRoutine(current, node.item.id));
                    setSelectedNaviItemId((current) => (current === node.item.id ? null : current));
                  }}
                  onEdit={() => {
                    // Always open the proven routine drawer (colored, nested
                    // step cards, toolbox). The master editor remains one tap
                    // deeper via the drawer's "edit container" button.
                    setOpenRoutineId(node.item.id);
                  }}
                  onCompleteStep={
                    isLive && !readOnly && !isCompletedRow && !isVetoedRow
                      ? onCompleteWithEnergy
                      : undefined
                  }
                  onComplete={
                    isLive &&
                    !readOnly &&
                    onCompleteRoutineWithEnergy &&
                    !isCompletedRow &&
                    !isVetoedRow
                      ? onCompleteRoutineWithEnergy
                      : undefined
                  }
                  onRemove={readOnly ? undefined : onRemove}
                  isPast={isPastRender}
                  isCompleted={isCompletedRow}
                  isVetoed={isVetoedRow}
                  isFrozen={readOnly || !!node.frozen || isCompletedRow || isVetoedRow}
                  isNowAnchor={isNowRow}
                  onToggleLock={readOnly ? undefined : onToggleLock}
                  childPhotoUrl={childPhotoUrl}
                  onDrop={(e, position) => handleDropOnRow(e, node.item, position)}
                />
              ) : (
                <SortableRow
                  key={node.item.id}
                  row={node}
                  isLive={isLive}
                  showTimer={timerMatches(node.item)}
                  activeTimer={timerMatches(node.item) ? activeTimer : undefined}
                  isPast={isPastRender}
                  isCompleted={isCompletedRow}
                  isVetoed={isVetoedRow}
                  isFrozen={readOnly || !!node.frozen || isCompletedRow || isVetoedRow}
                  isNowAnchor={isNowRow}
                  opening={editingItemId === node.item.id}
                  onOpen={() => {
                    if (isVetoedRow || readOnly) return;
                    setEditingItemId(node.item.id);
                  }}
                  selected={selectedNaviItemId === node.item.id}
                  onSelect={() =>
                    setSelectedNaviItemId((current) =>
                      current === node.item.id ? null : node.item.id,
                    )
                  }
                  onPrefetch={prefetchActivityEditor}
                  onComplete={readOnly ? undefined : onCompleteWithEnergy}
                  onPatch={readOnly ? undefined : onPatch}
                  onToggleLock={readOnly ? undefined : onToggleLock}
                  onRemove={isVetoedRow || readOnly ? undefined : onRemove}
                  onClearVeto={isVetoedRow && !readOnly ? onClearVeto : undefined}
                  onUndoComplete={isCompletedRow && !readOnly ? onUndoComplete : undefined}
                  onDrop={(e, position) => handleDropOnRow(e, node.item, position)}
                  childPhotoUrl={childPhotoUrl}
                  conceptEnergyDelta={conceptEnergyById.get(node.item.conceptId)}
                />
              );
            if (i === pastPreviewIndex) {
              // Preview card only: no bubbles, logs or ask chips.
              pastPreviewCard = rendered;
              return null;
            }
            // PROTOCOL ORDER: an episode always reads the same way —
            //   [vetoed card]  "I don't want X"  "I want Y"  [replacement card]
            // so the refusal hangs BELOW its struck-through card and the wish
            // ABOVE the activity it produced.
            const bubblesBefore = messagesBefore.length ? (
              <div
                key={`msgs-before-wrap-${i}`}
                // A booking sentence above its card drives the battery when it
                // reaches the toolbox — the parent sees what that sentence booked.
                data-energy-prediction-row={
                  node.kind === "item" && messagesBefore.some((m) => m.energyBooked != null) ? node.item.id : undefined
                }
              >
              <KidMessageBubbles
                key={`msgs-before-${i}`}
                messages={messagesBefore}
                childName={childName}
                childPhotoUrl={childPhotoUrl}
                onDismiss={onDismissKidMessage}
                onUndoEnergy={onUndoKidMessageEnergy}
                resolveWishConcept={resolveWishConcept}
                onQueueWish={isLiveDay && !readOnly && onInsertConcept ? queueWish : undefined}
                replacementOptions={replacementOptions}
              />
              </div>
            ) : null;
            const bubblesAfter = messagesAfter.length ? (
              <KidMessageBubbles
                key={`msgs-after-${i}`}
                messages={messagesAfter}
                childName={childName}
                childPhotoUrl={childPhotoUrl}
                onDismiss={onDismissKidMessage}
                onUndoEnergy={onUndoKidMessageEnergy}
                resolveWishConcept={resolveWishConcept}
                onQueueWish={isLiveDay && !readOnly && onInsertConcept ? queueWish : undefined}
                replacementOptions={replacementOptions}
              />
            ) : null;
            // The day's own notes read like the sentences: they happened AFTER
            // the card began, so they hang below it — after the child's words.
            const logChips = node.kind === "item" ? (dayLogByRow?.get(node.item.id) ?? []) : [];
            const askRowId = node.kind === "item" ? node.item.id : null;
            const ask = askRowId ? autoLogAskByRow?.get(askRowId) : undefined;
            const addPlacement = brainPlusPlacement({
              hasQuestion: Boolean(ask),
              logCount: logChips.length,
              canAdd: Boolean(onAddDayLog || (askRowId && onOpenAutoLog)),
            });
            const logAfter = logChips.length ? (
              <DayLogChips
                key={`log-after-${i}`}
                chips={logChips}
                onOpen={onOpenDayLogChip}
                onAddLog={
                  addPlacement === "rail" && onAddDayLog && node.kind === "item"
                    ? () => onAddDayLog(node.item.id)
                    : undefined
                }
              />
            ) : null;
            // A question that went unanswered leaves a quiet place, never a
            // warning: one small chip, tappable for as long as the day lasts.
            const askAfter =
              addPlacement === "solo" && ask && askRowId && onOpenAutoLog ? (
                <BrainPlusChip
                  key={`ask-after-${i}`}
                  kind={ask.kind}
                  pulsing={ask.pulsing}
                  compact
                  onClick={() => onOpenAutoLog(askRowId, ask.kind)}
                />
              ) : null;
            // The lifted toolbox card announces its slot with a real row-sized
            // placeholder, exactly where it will land.
            const slotRowId = node.kind === "item" ? node.item.id : null;
            const slotHere =
              toolboxDrag && toolboxDrop && slotRowId && toolboxDrop.rowId === slotRowId
                ? toolboxDrop.edge
                : null;
            // Live: the dashed insert row IS the drop marker (one marker only).
            const liveDropRow = isLiveDay && !nested && onInsertConcept;
            const dropMarker = (key: string) =>
              liveDropRow ? (
                <LiveInsertSlot key={key} busy={false} dragging onCancel={cancelInsert} />
              ) : (
                <ToolboxDropSlot key={key} />
              );
            const slotBefore = slotHere === "before" ? dropMarker(`slot-before-${i}`) : null;
            const slotAfter = slotHere === "after" ? dropMarker(`slot-after-${i}`) : null;
            const liveInsertAfter =
              node.kind === "item" &&
              onInsertConcept &&
              !(toolboxDrag && liveDropRow) &&
              insertTarget?.afterItemId === node.item.id &&
              !(liveAnchorItemId && insertTarget.beforeItemId === liveAnchorItemId) ? (
                <LiveInsertSlot busy={insertBusy} pending={pendingInserts} onCancel={cancelInsert} />
              ) : null;
            // Bedtime is Now (night paused): the insert row sits directly above it.
            const liveInsertBeforeNow =
              node.kind === "item" &&
              onInsertConcept &&
              !(toolboxDrag && liveDropRow) &&
              liveAnchorItemId === node.item.id &&
              insertTarget?.beforeItemId === node.item.id ? (
                <LiveInsertSlot busy={insertBusy} pending={pendingInserts} onCancel={cancelInsert} />
              ) : null;
            const stripPromise = isLiveDay && node.kind === "item" && !node.item.isRoutine ? promiseByItem.get(node.item.id) : undefined;
            const promiseStrip = stripPromise ? (
              <PlannedPromiseStrip promise={stripPromise} promises={wishPromises} childName={childName} onQueueReplacement={!readOnly && onInsertConcept ? queueWish : undefined} />
            ) : null;
            const dockCard =
              isLiveDay && !nested && node.kind === "item" &&
              Boolean(bubblesAfter || logAfter || (node.item.id === bedtimeRowId && kidNightMessages?.length));
            const episode = (
              <div className="relative">
                {bubblesBefore}
                {promiseStrip}
                {dockCard ? (
                  /* Plain CSS sticky, no snap: the card rests under the toolbox
                     while its own sentences scroll, then the next episode pushes it away. */
                  <div data-live-dock-card="" className="live-dock-card sticky z-20" style={{ top: "var(--live-dock-top, 0px)" }} onClickCapture={stickyHomeClick}>
                    {rendered}
                  </div>
                ) : rendered}
                {node.kind === "item" && node.item.id === bedtimeRowId ? nightBlock : null}
                {bubblesAfter}
                {logAfter}
                {askAfter}
                {firstSlot}
                {liveInsertAfter}
              </div>
            );
            return isNowRow ||
              dividerBefore ||
              promiseStrip ||
              anchorBefore ||
              bubblesBefore ||
              bubblesAfter ||
              (node.kind === "item" && node.item.id === bedtimeRowId) ||
              logAfter ||
              askAfter ||
              liveInsertAfter ||
              liveInsertBeforeNow ||
              liveBefore ||
              liveAfter ||
              firstSlot ||
              slotBefore ||
              slotAfter ? (
              <Fragment key={`row-${i}`}>
                {dividerBefore}
                {anchorBefore}
                {slotBefore}
                {liveInsertBeforeNow}
                {/* While the past is hidden its pull sits ABOVE the toolbox, so
                    the toolbox can rest flush on the Now box. */}
                {liveBefore && !livePastHidden ? (
                  <LiveSectionMarker direction="before" count={liveCounts.before} />
                ) : null}
                {isNowRow ? (
                  <div className="relative">
                    {/* The Now box holds only Now; the child's words, notes and
                        the insert slot follow it, in protocol order. Sticky inside
                        its own episode, so it stays visible over its messages. */}
                    {promiseStrip}
                    <div data-now-sentinel="" aria-hidden className="h-0" />
                    <div
                      data-now-episode="true"
                      className="now-episode sticky z-20 rounded-2xl border border-primary/55 bg-now-surface p-1.5"
                      style={{ top: "var(--live-dock-top, 0px)" }}
                      onClickCapture={stickyHomeClick}
                    >
                      {rendered}
                    </div>
                    {node.kind === "item" && node.item.id === bedtimeRowId ? nightBlock : null}
                    {bubblesBefore}
                    {bubblesAfter}
                    {logAfter}
                    {askAfter}
                    {afterNowSlot}
                    {/* Fixed order: Now box, Danach line, then the insert row. */}
                    {firstSlot}
                    {liveAfter ? <LiveSectionMarker direction="after" count={liveCounts.after} /> : null}
                    {liveInsertAfter}
                  </div>
                ) : (
                  <>
                    {episode}
                    {liveAfter ? <LiveSectionMarker direction="after" count={liveCounts.after} /> : null}
                  </>
                )}
                {slotAfter}
              </Fragment>
            ) : (
              rendered
            );
          })}
          {ordered.length === 0 ? (
            <EmptyDropZone
              label={
                nested ? t("planner:queueEditor.emptyRoutine") : t("planner:queueEditor.emptyDay")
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
      {typeof document !== "undefined"
        ? createPortal(
            <DragOverlay
              dropAnimation={{ duration: 180, easing: "cubic-bezier(0.18, 0.67, 0.6, 1.22)" }}
            >
              {activeDragItem ? (
                <DragOverlayCard item={activeDragItem} />
              ) : toolboxDrag ? (
                <ToolboxDragCard data={toolboxDrag} />
              ) : null}
            </DragOverlay>,
            document.body,
          )
        : null}
    </>
  );

  /**
   * ONE EDITOR: a row that stands for a real activity opens the long shared
   * activity editor, with today's fields handed in as its day branch. Only rows
   * without an activity behind them (and routine containers) keep the small
   * day-only drawer below.
   */
  const editingConceptId =
    editingItem && !editingItem.isRoutine ? (editingItem.conceptId ?? null) : null;

  const activityEditor =
    editingItem && editingConceptId ? (
      <ActivityEditorHost
        conceptId={editingConceptId}
        onClose={() => setEditingItemId(null)}
        dayBranch={
          <div className="space-y-3 md:col-span-2">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 rounded-2xl bg-white/92 p-3 text-slate-900 ring-1 ring-slate-900/15">
              <div className="min-w-0">
                <DayItemFields
                  item={editingItem}
                  onPatch={onPatch}
                  activeTimer={timerMatches(editingItem) ? activeTimer : undefined}
                />
              </div>
              <div className="flex shrink-0 items-center justify-end gap-2 pb-0.5">
                {isLive ? (
                  <RowActions
                    item={editingItem}
                    onToggleLock={onToggleLock}
                    onComplete={(id) => {
                      setEditingItemId(null);
                      onCompleteWithEnergy?.(id);
                    }}
                    onRemove={async (id) => {
                      try {
                        await onRemove?.(id);
                        setEditingItemId(null);
                      } catch {
                        /* parent already toasted; keep the drawer open for a retry */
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
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-600 p-2 text-white hover:bg-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        }
        footerBranch={
          !editingItem.isRoutine && !editingItem.parentItemId && onConvertToRoutine ? (
            <div className="md:col-span-2 rounded-2xl bg-white/92 p-4 text-slate-900 ring-1 ring-slate-900/15">
              <p className="text-base font-semibold">{t("planner:queueEditor.convertHeader")}</p>
              <p className="mt-1 text-sm text-slate-700">{t("planner:queueEditor.convertHelp")}</p>
              <div className="mt-3 flex gap-2">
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
                      "focus-ring h-11 w-11 rounded-full ring-1 ring-slate-900/15 transition-transform hover:scale-105",
                      ROUTINE_BG[color],
                    )}
                    aria-label={t("planner:queueEditor.convertColorAria", { color })}
                    title={t("planner:queueEditor.convertColorAria", { color })}
                  />
                ))}
              </div>
            </div>
          ) : null
        }
      />
    ) : null;
  const createEditor = createRequest ? (
    <ActivityEditorHost
      conceptId={null}
      createKey={createRequest.key}
      createInitialLabel={createRequest.label}
      onClose={() => setCreateRequest(null)}
      onCreated={(created) => {
        const concept: BuilderConcept = { ...created, tags: [] };
        /* The insert row can vanish while the full-screen guided creator is
         * open (toolbox collapses, rows re-order). Fall back to the target
         * captured when "new activity" was pressed, then to "right after Now",
         * so a new activity from Live always lands in today. */
        const target =
          insertTarget ??
          createRequest?.target ??
          (isLive && !nested && liveAnchorItemId
            ? createNowInsertTarget(ordered, liveAnchorItemId, nowIsBedtime)
            : null);
        if (target && onInsertConcept) {
          const write = liveInsertWriteTarget(target);
          runQueuedInsert(concept.label, () => onInsertConcept(concept, write));
        }
        /* The editor STAYS open: the new activity is already in the day, and
         * the picture step continues inside the same drawer. It closes through
         * its own close button (onClose). */
      }}
    />
  ) : null;

  const editDrawer = (
    <Drawer
      open={!!editingItem && !editingConceptId}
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
                editingItem.conceptColor === "blue" && "bg-sky-100/60",
                editingItem.conceptColor === "pink" && "bg-pink-100/60",
                editingItem.conceptColor === "mint" && "bg-emerald-100/60",
                editingItem.conceptColor === "peach" && "bg-orange-100/60",
                editingItem.conceptColor === "lavender" && "bg-violet-100/60",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <UniversalIcon
                    source={universalSourceFromPlannerItem(editingItem)}
                    size="lg"
                    crop
                    className="!h-24 !w-24 shrink-0 rounded-2xl border border-zinc-200 bg-white"
                  />
                  <DrawerTitle className="flex min-w-0 flex-1 items-start gap-1.5 pt-1 text-lg font-bold">
                    {editingItem.source === "ai" ? (
                      <Bot className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    ) : editingItem.source === "template" || editingItem.source === "calendar" ? (
                      <CalendarDays
                        className="mt-1 h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                    ) : (
                      <User className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    )}
                    <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                      <LocalizedLabel id={editingItem.conceptId} text={editingItem.label} />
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
                        onCompleteWithEnergy?.(id);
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
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 p-2 text-red-600 hover:bg-zinc-200"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </div>
              <ItemEnergyHeaderTag
                itemId={editingItem.plannedDayItemId ?? null}
                fallbackId={editingItem.id}
              />
              {editingItem.aiRationale ? (
                <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm leading-snug text-primary/90">
                  <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-primary">
                    {t("planner:queueEditor.aboutThisStep")}
                  </p>
                  <p className="italic">{editingItem.aiRationale}</p>
                </div>
              ) : null}
            </div>
            <div className="box-border flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-10 pt-4">
              <DayItemFields
                item={editingItem}
                onPatch={onPatch}
                activeTimer={timerMatches(editingItem) ? activeTimer : undefined}
              />
              <ItemEnergyField
                itemId={editingItem.plannedDayItemId ?? null}
                fallbackId={editingItem.id}
                conceptId={editingItem.conceptId ?? null}
              />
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
                  source={{
                    kind: "routine",
                    symbol: openRoutine.symbol,
                    fallbackGlyph: openRoutine.symbol,
                  }}
                  size="sm"
                  className="bg-white/40"
                />
                <LocalizedLabel entity="saved_routine" id={null} text={openRoutine.label} />
                <span className="text-sm font-normal opacity-70">
                  {t("planner:queueEditor.routineSubtitle")}
                </span>
              </DrawerTitle>
              <button
                type="button"
                onClick={() => {
                  if (openRoutine.savedRoutineId) {
                    setOpenRoutineId(null);
                    setMasterRoutineId(openRoutine.savedRoutineId);
                  } else {
                    setOpenRoutineId(null);
                    setEditingItemId(openRoutine.id);
                  }
                }}
                className="rounded-full border border-current/30 px-3 py-1 text-sm font-semibold opacity-80 hover:opacity-100"
              >
                {t("planner:queueEditor.editContainer")}
              </button>
            </div>
            {/* Scrollable list (flex-1). The toolbox now lives INSIDE the
                nested editor so a lifted card uses the same drag mechanic and
                shows the same insert placeholder as reordering. */}
            <div
              className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-4 pt-3"
              data-vaul-no-drag
            >
              <SharedQueueEditor
                items={routineChildren}
                mode={mode}
                concepts={concepts}
                availableTags={availableTags}
                savedRoutines={savedRoutines}
                onDeleteSavedRoutine={onDeleteSavedRoutine}
                energyPlanDate={energyPlanDate}
                nested
                nestedBuilder={!readOnly}
                readOnly={readOnly}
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
                    defaultEstimatedDurationMinutes:
                      payload.defaultEstimatedDurationMinutes ?? null,
                  });
                  void segment;
                  void insertAt;
                }}
                onAddConcept={(concept) => onAddChild?.(openRoutine.id, concept)}
                onComplete={onCompleteWithEnergy}
                onToggleLock={onToggleLock}
              />
              {isLive && !readOnly && openRoutine.plannedDayItemId ? (
                <RoutineSyncForward plannedDayItemId={openRoutine.plannedDayItemId} />
              ) : null}
            </div>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  ) : null;

  const body = (
    <DockPromiseContext.Provider value={dockPromiseValue}>
      {/* CONTRACT: the toolbox lives INSIDE this DndContext so lifting a new
          activity and moving an existing row are literally the same gesture,
          with the same live placeholder. Do not move it back outside. */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragMove={trackToolboxSlot}
        onDragOver={trackToolboxSlot}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <span className="sr-only" role="status" aria-live="polite">
          {insertAnnouncement}
        </span>
        {isLive && !nested && livePastHidden && liveSections.beforeNowIndex >= 0 ? (
          <LivePastPull count={liveCounts.before} onReveal={revealPast} preview={pastPreviewCard} />
        ) : null}
        {isLiveDay && !nested ? <DuePromiseBanner onQueue={!readOnly && onInsertConcept ? queueWish : undefined} childName={childName} replacementOptions={replacementOptions} /> : null}
        {!bedtimeRowId ? nightBlock : null}
        {concepts && availableTags && !nested && !readOnly ? (
          <StickyBuilderBar
            concepts={concepts}
            availableTags={availableTags}
            savedRoutines={savedRoutines}
            onDeleteSavedRoutine={onDeleteSavedRoutine}
            onPick={(concept) => {
              if (insertTarget && onInsertConcept) {
                const write = liveInsertWriteTarget(insertTarget);
                runQueuedInsert(concept.label, () => onInsertConcept(concept, write));
                return;
              }
              if (insertBusy) return;
              onAddConcept?.(concept);
            }}
            onPickRoutine={async (routineId) => {
              if (insertTarget && onInsertSavedRoutine) {
                const write = liveInsertWriteTarget(insertTarget);
                const name = savedRoutines?.find((r) => r.id === routineId)?.name ?? "";
                runQueuedInsert(name, () => onInsertSavedRoutine(routineId, write));
                return;
              }
              if (insertBusy) return;
              await onAddSavedRoutine?.(routineId);
            }}
            energyPlanDate={energyPlanDate}
            energyTone={theme === "blue" ? "light" : "default"}
            collapseScope={isLive ? "live" : "plan"}
            dndEnabled
            forceExpanded={Boolean(insertTarget)}
            onCreateActivity={(label) => setCreateRequest({ key: Date.now(), label, target: insertTarget })}
            renderHeader={
              isLive && renderLiveCommandBar
                ? ({ collapsed, toggle }) =>
                    renderLiveCommandBar({
                      collapsed,
                      // "+" always starts inserting after Now; collapse ends it.
                      toggle: () => {
                        if (insertTarget) {
                          cancelInsert();
                          return;
                        }
                        if (collapsed && onInsertConcept && startInsertAtNow()) return;
                        toggle();
                      },
                    })
                : undefined
            }
          />
        ) : null}
        {beforeRowsSlot && !nested ? (
          <div className={cn("mt-2", isLive && "mx-auto w-full md:max-w-4xl")}>{beforeRowsSlot}</div>
        ) : null}
        <div
          ref={editorRootRef}
          id={editorRootId}
          className={cn(!nested && !isLive && "mt-1", isLive && !nested && "mx-auto w-full md:max-w-4xl")}
        >
          {editor}
        </div>
        {nestedBuilder && concepts && availableTags && !readOnly ? (
          <div
            className="sticky bottom-0 z-10 mt-2 border-t border-current/10 bg-background/95 px-1 py-2 backdrop-blur"
            data-vaul-no-drag
          >
            <BuilderBar
              concepts={concepts}
              availableTags={availableTags}
              savedRoutines={savedRoutines}
              onDeleteSavedRoutine={onDeleteSavedRoutine}
              onPickConcept={onAddConcept}
              dndEnabled
            />
          </div>
        ) : null}
      </DndContext>
      {createEditor}
      {editDrawer}
      {activityEditor}
      {routineDrawer}
      {!nested ? (
        <RoutineMasterEditorDrawer
          routineId={masterRoutineId}
          onClose={() => setMasterRoutineId(null)}
          onChanged={onSavedRoutineChanged}
        />
      ) : null}
      {!nested && isLive && !readOnly ? <ParentTalkDrawer /> : null}
      {!nested && !readOnly && (isLive || dayClass === "today") ? (
        <JumpToNowChip
          rootId={editorRootId}
          anchorSelector={isLive ? "[data-now-episode='true']" : undefined}
        />
      ) : null}
    </DockPromiseContext.Provider>
  );

  if (theme === "blue") {
    return <div className="theme-blue text-foreground">{body}</div>;
  }
  return body;
}

/**
 * The visible slot a lifted toolbox card will drop into — same height and
 * radius as a plan row, so the day never jumps at the moment of release.
 */
function ToolboxDropSlot() {
  const { t } = useTranslation(["planner"]);
  return (
    <div
      aria-hidden
      className="ml-[3.25rem] flex min-h-14 items-center justify-center rounded-xl border-2 border-dashed border-primary bg-primary/10 px-3 text-sm font-semibold text-primary"
    >
      {t("planner:queueEditor.dropHere")}
    </div>
  );
}

function LiveInsertSlot({
  busy,
  dragging = false,
  pending = [],
  onCancel,
}: {
  busy: boolean;
  dragging?: boolean;
  pending?: ReadonlyArray<{ key: number; label: string }>;
  onCancel: () => void;
}) {
  const { t } = useTranslation(["planner"]);
  return (
    <>
    {pending.map((entry) => (
      <div
        key={entry.key}
        data-live-insert-pending=""
        className="mt-1.5 flex min-h-11 w-full items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-1.5 text-base font-semibold text-foreground opacity-80"
      >
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-primary motion-reduce:animate-none" aria-hidden />
        <span className="flex-1 truncate"><LocalizedLabel id={null} text={entry.label} /></span>
        <span className="text-sm font-medium text-muted-foreground">{t("planner:queueEditor.insertSaving")}</span>
      </div>
    ))}
    <div
      data-live-insert-slot=""
      aria-hidden={dragging || undefined}
      className="mt-1.5 flex min-h-11 w-full items-center gap-2 rounded-xl border border-dashed border-primary/55 bg-primary/10 px-2 py-1.5 text-sm font-semibold text-primary"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-xl font-semibold text-primary-foreground shadow-sm">
        +
      </span>
      <span className="flex-1">
        {t(busy ? "planner:queueEditor.insertSaving" : "planner:queueEditor.insertPlaceholder")}
      </span>
      {dragging ? null : (
        <button
          type="button"
          onClick={onCancel}
          className="focus-ring min-h-11 rounded-lg px-2 text-sm font-semibold text-primary active:bg-primary/20"
        >
          {t("planner:queueEditor.cancelInsert")}
        </button>
      )}
    </div>
    </>
  );
}

/** The card that follows the finger while a toolbox item is being placed. */
function ToolboxDragCard({ data }: { data: ToolboxDragData }) {
  const label = data.kind === "concept" ? data.concept.label : data.name;
  const glyph = data.kind === "concept" ? data.concept.glyph : data.symbol;
  return (
    <div className="pointer-events-none flex max-w-56 items-center gap-2 rounded-xl border border-primary bg-white px-3 py-2 shadow-lg">
      <span aria-hidden className="text-xl leading-none">
        {glyph}
      </span>
      <span className="truncate text-base font-bold text-zinc-900"><LocalizedLabel id={data.kind === "concept" ? (data.concept as { key?: string }).key ?? null : null} text={label} /></span>
    </div>
  );
}

function SortableRow({
  row,
  isLive,
  showTimer,
  activeTimer,
  isPast = false,
  isCompleted = false,
  isVetoed = false,
  isFrozen = false,
  isNowAnchor = false,
  opening = false,
  selected = false,
  onSelect,
  onOpen,
  onPrefetch,
  onComplete,
  onPatch,
  onToggleLock,
  onRemove,
  onClearVeto,
  onUndoComplete,
  onDrop,
  childPhotoUrl,
  conceptEnergyDelta,
}: {
  row: WaterfallRow;
  isLive: boolean;
  showTimer: boolean;
  activeTimer?: ActiveTimerSnapshot | null;
  isPast?: boolean;
  isCompleted?: boolean;
  isVetoed?: boolean;
  isFrozen?: boolean;
  isNowAnchor?: boolean;
  opening?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  onOpen: () => void;
  onPrefetch?: () => void;
  onComplete?: (id: string) => void;
  onPatch?: (id: string, patch: Partial<PlannerQueueItem>) => void;
  onToggleLock?: (itemId: string, nextLocked: boolean) => void;
  onRemove?: (id: string) => Promise<unknown> | void;
  onClearVeto?: (id: string) => Promise<unknown> | void;
  onUndoComplete?: (id: string) => Promise<unknown> | void;
  onDrop: (e: React.DragEvent, position: "before" | "after") => void;
  childPhotoUrl?: string | null;
  conceptEnergyDelta?: number | null;
}) {
  const { t } = useTranslation(["planner"]);
  const reduceMotion = useReducedMotion();
  const [undoing, setUndoing] = useState(false);
  const item = row.item;
  // Energy Ledger chip (null unless a ledger has been published for this day).
  const energyChip = useEnergyChip(item.plannedDayItemId, item.id);
  const effectiveDelta =
    energyChip?.delta ?? effectiveEnergyDelta({ energyDelta: conceptEnergyDelta });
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
  const visualState = resolveTimelineVisualState({
    isNow: isNowAnchor,
    isCompleted,
    isVetoed,
    isPast,
    isFrozen,
  });
  const naviActions = resolveLiveNaviActions({
    visualState,
    selected,
    readOnly: !isLive,
    vetoed: isVetoed,
    canComplete: Boolean(onComplete && item.status !== "completed"),
    canRemove: Boolean(onRemove),
  });
  // Only history (done/vetoed) fades; open rows always show the living activity.
  // Opaque always: docked history cards must hide the chat scrolling below.
  const rowOpacity = 1;
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  function edgeFromEvent(e: React.DragEvent): "before" | "after" {
    const rect = e.currentTarget.getBoundingClientRect();
    return e.clientY < rect.top + rect.height / 2 ? "before" : "after";
  }
  return (
    <motion.div
      layout={reduceMotion ? false : "position"}
      animate={{ opacity: rowOpacity, scale: visualState === "done" ? 0.995 : 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.24, ease: "easeOut" }}
      ref={setNodeRef}
      style={style}
      data-vaul-no-drag
      data-planner-row-id={row.item.id}
      data-energy-prediction-phase={visualState === "now" ? "now" : visualState === "future" ? "forecast" : "earlier"}
      data-now-anchor={isNowAnchor ? "true" : undefined}
      className={cn(
        "min-w-0 transition-opacity",
        isLive && "md:ml-8 md:w-[calc(100%-2rem)]",
        isDragging && "z-10 opacity-80",
        // QUEUE-FIRST INVARIANT: `isPast` is render-only. NEVER use it to
        // gate pointer-events, disabled, tabIndex, or listener attachment —
        // parents must keep full control (lock/complete/delete/drag) over
        // past rows; the dim is a "running behind schedule" visual cue.
        visualState === "done" && "saturate-50",
      )}
    >
      <div className="flex items-stretch gap-1.5">
        {/* Time chip — flexible: muted "{n}m" centered; fixed: bold start + "bis HH:MM" */}
        <TimeRail row={row} isNowAnchor={isNowAnchor} />
        {/* Row body */}
        <div
          role="button"
          tabIndex={0}
          onClick={isLive && onSelect ? onSelect : onOpen}
          onPointerEnter={onPrefetch}
          onFocus={onPrefetch}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (isLive && onSelect) onSelect();
              else onOpen();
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
            "live-row-card relative isolate flex min-w-0 flex-1 cursor-pointer flex-col overflow-hidden rounded-xl border transition-[border-color,box-shadow,background-color]",
            "border-zinc-200 bg-slate-100 text-zinc-900 shadow-sm hover:bg-slate-200",
            "",
            /* CONTRACT: card colour is derived from the energy step (green =
               charges, red = drains, white = neutral). Manual concept colours
               are retired and deliberately ignored here. */
            surfaceClassForDelta(effectiveDelta),
            visualState === "done" && "!border-slate-300 !bg-slate-200",
            visualState === "now" && "min-h-[88px] border-primary shadow-lg ring-2 ring-primary/20",
            selected &&
              visualState !== "now" &&
              "border-primary/70 shadow-md ring-2 ring-primary/20",

            showTimer && "border-primary/70 ring-1 ring-primary/40",
            dropEdge && "ring-2 ring-primary border-primary",
            dropEdge === "before" && "shadow-[inset_0_3px_0_0_hsl(var(--primary))]",
            dropEdge === "after" && "shadow-[inset_0_-3px_0_0_hsl(var(--primary))]",
          )}
        >
          <div className="flex min-w-0 items-stretch">
            {/* Full-bleed image + drag handle (massive mobile hit area) */}
            <ImageDragHandle
              item={item}
              isFrozen={isFrozen}
              attributes={attributes}
              listeners={listeners}
              stopClick={stop}
              ariaLabel={isFrozen ? undefined : t("planner:queueEditor.dragReorderAria")}
            />

            {/* Two-line navigation card: readable title, then energy/status. */}
            <div className="flex min-h-[72px] min-w-0 flex-1 flex-col justify-center gap-1.5 px-2.5 py-2.5">
              <div className="flex min-w-0 items-start gap-1.5">
                <p
                  className={cn(
                    "line-clamp-2 min-w-0 flex-1 text-base font-bold leading-snug",
                    (isCompleted || isVetoed) && "line-through decoration-2",
                  )}
                >
                  <LocalizedLabel id={item.conceptId} text={item.label} />
                </p>
                {(isCompleted || isVetoed) && item.isOlderVersion ? <OlderVersionHint /> : null}
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <RoutineOriginBadge origin={item.routineOrigin} />
                {isCompleted ? (
                  <span
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-600/15 px-1.5 py-0.5 text-sm font-semibold text-emerald-800"
                    aria-label={t("planner:queueEditor.doneBadge")}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden />
                    {t("planner:queueEditor.doneBadge")}
                  </span>
                ) : null}
                {isVetoed ? (
                  <span
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-600/15 px-1.5 py-0.5 text-sm font-semibold text-rose-800"
                    aria-label={t("planner:queueEditor.vetoBadge")}
                  >
                    {childPhotoUrl ? (
                      <img
                        src={childPhotoUrl}
                        alt=""
                        className="h-5 w-5 rounded-full object-cover ring-1 ring-white/70"
                        loading="lazy"
                      />
                    ) : (
                      <X className="h-3.5 w-3.5" aria-hidden />
                    )}
                    {t("planner:queueEditor.vetoBadge")}
                  </span>
                ) : null}
                {item.interestBridgeFor ? (
                  <span
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-sm font-medium text-amber-700"
                    title={
                      item.interestTag
                        ? t("planner:queueEditor.interestBridgeTooltipNamed", {
                            tag: item.interestTag,
                          })
                        : t("planner:queueEditor.interestBridgeTooltip")
                    }
                    aria-label={t("planner:queueEditor.interestBridgeBadge")}
                  >
                    <BearBrandMark size={16} shape="circle" />
                    {t("planner:queueEditor.interestBridgeBadge")}
                  </span>
                ) : null}
                {!isVetoed ? (
                  <EnergyImpactChip
                    delta={effectiveDelta}
                    label={t("planner:energy.chipAria", {
                      label: item.label,
                      value: effectiveDelta,
                    })}
                    className={cn(
                      "shrink-0",
                      energyChip?.isTippingPoint && "ring-1 ring-energy-low",
                    )}
                  />
                ) : null}
              </div>
            </div>
            {/* Timer + lock deliberately do NOT render on the card: they ate
                the space long titles and the energy chip need. Both stay fully
                available inside the item drawer (a running timer keeps its
                ring highlight on the card). */}
            {isLive && !isVetoed && opening ? (
              opening ? (
                <span
                  className="absolute inset-y-0 right-0 z-20 flex items-center bg-white/85 px-3 backdrop-blur-sm"
                  aria-live="polite"
                >
                  <span className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-3 text-sm font-semibold text-primary-foreground shadow-sm">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    {t("planner:queueEditor.opening")}
                  </span>
                </span>
              ) : null
            ) : null}
            {isLive && isCompleted && onUndoComplete ? (
              <div className="flex shrink-0 items-center pr-2" onClick={stop}>
                <button
                  type="button"
                  disabled={undoing}
                  aria-busy={undoing}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (undoing) return;
                    setUndoing(true);
                    void Promise.resolve(onUndoComplete(item.id)).finally(() => setUndoing(false));
                  }}
                  aria-label={t("planner:queueEditor.undoCompleteAria", { label: item.label })}
                  title={t("planner:queueEditor.undoCompleteTitle")}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/70 text-slate-700 hover:bg-white"
                >
                  {undoing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RotateCcw className="h-4 w-4" aria-hidden />}
                </button>
              </div>
            ) : null}
            {isLive && isVetoed && onClearVeto ? (
              <div className="flex shrink-0 items-center" onClick={stop}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void onClearVeto(item.id);
                  }}
                  aria-label={t("planner:queueEditor.clearVetoAria", { label: item.label })}
                  title={t("planner:queueEditor.clearVetoTitle")}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ) : null}
          </div>
          {isLive &&
          !opening &&
          (isNowAnchor || naviActions.showComplete || naviActions.showEdit || naviActions.showRemove) ? (
            <LiveNaviActionDock
              item={item}
              actions={naviActions}
              modeItem={isNowAnchor ? item : undefined}
              onComplete={onComplete}
              onEdit={onOpen}
              onPatch={onPatch}
              onToggleLock={onToggleLock}
              onRemove={onRemove}
              activeTimer={activeTimer}
              stop={stop}
            />
          ) : null}
        </div>
      </div>
      {/* PROTOCOL ORDER: the child's sentences render ABOVE the row (see the
          waterfall map) — first what was said, then the activity it led to. */}
    </motion.div>
  );
}

/**
 * The Now row's left column: "LIVE" while the box floats free, a tall Talker
 * block once the toolbox docks (the toolbox already says "Jetzt", so the word
 * would only repeat it). Same w-11 column — the card never resizes.
 */
function LiveNowEmblem() {
  const { t } = useTranslation(["planner", "live"]);
  const openTalker = useParentTalkDrawer((s) => s.setOpen);
  return (
    <div className="live-now-emblem flex w-11 shrink-0 select-none flex-col items-center justify-center gap-2">
      <span
        className="live-now-word flex items-center justify-center px-1 text-sm font-bold uppercase text-primary"
        style={{ writingMode: "vertical-rl", rotate: "180deg" }}
        aria-hidden="true"
      >
        {t("planner:nowLine.liveLabel")}
      </span>
      <button
        type="button"
        onClick={(e) => openTalker(true, e.currentTarget)}
        aria-label={t("live:parentTalk.open")}
        className="live-now-talk focus-ring flex w-10 flex-col items-center justify-center gap-1 rounded-xl text-foreground"
      >
        <MessageCircleIcon className="h-5 w-5" strokeWidth={1.75} fill="currentColor" aria-hidden />
        <span className="live-now-talk-label text-sm font-semibold" style={{ writingMode: "vertical-rl", rotate: "180deg" }}>{t("live:parentTalk.short")}</span>
      </button>
    </div>
  );
}

/**
 * Left timeline rail (w-11). v4 Queue-First contract:
 *  - Flexible rows show ONLY a muted "{n}m" duration label, no clock times.
 *  - Fixed rows show the bold start time + a small muted "bis HH:MM" below.
 *
 * LIVE MODE: the live flow deliberately carries NO computed clock times
 * (accounting, not forecast), so the duration must come from the row's own
 * estimate — deriving it from empty start/end strings rendered "0m" for every
 * row. Protocol rows (completed / vetoed) show no duration at all: they are
 * record, not plan.
 */
function TimeRail({
  row,
  childItems,
  isNowAnchor = false,
}: {
  row: WaterfallRow;
  childItems?: PlannerQueueItem[];
  isNowAnchor?: boolean;
}) {
  const { t } = useTranslation(["planner"]);
  // NOW MARKER: the active row trades its time column for an upright "Jetzt"
  // pill. Same w-11 column, no height of its own — the card never resizes.
  if (isNowAnchor) {
    return <LiveNowEmblem />;
  }
  if (row.isFixed) {
    return (
      <div className="w-11 shrink-0 select-none border-t-2 border-foreground pr-1 pt-1 text-right tabular-nums">
        <div className="text-sm font-bold leading-tight text-foreground">{row.computedStart}</div>
        <div className="text-sm leading-tight text-muted-foreground/70">
          {t("planner:queueEditor.untilShort", { time: row.computedEnd })}
        </div>
      </div>
    );
  }

  const isProtocolRow = Boolean(row.item.vetoedAt) || row.item.status === "completed";
  const startMin = hhmmToMinutes(row.computedStart);
  const endMin = hhmmToMinutes(row.computedEnd);
  const durMin =
    startMin != null && endMin != null && endMin > startMin
      ? endMin - startMin
      : getEstimatedDurationMinutes(row.item, childItems);
  return (
    <div className="flex w-11 shrink-0 select-none items-center justify-end pr-1 text-sm tabular-nums text-muted-foreground/70">
      {isProtocolRow ? null : t("planner:queueEditor.minutesShort", { n: durMin })}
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
  attributes: DraggableAttributes;
  listeners: DraggableSyntheticListeners;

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
        className="absolute inset-0 overflow-hidden bg-slate-100"
        style={{
          WebkitMaskImage: "linear-gradient(to right, black 60%, transparent 100%)",
          maskImage: "linear-gradient(to right, black 60%, transparent 100%)",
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
  // An empty stretch of the day is a real drop target in the SAME mechanic as
  // the rows: lifting a toolbox card over it lands the activity in the gap.
  const drop = useDroppable({ id: `${GAP_DROP_PREFIX}${gap.insertAt}` });
  return (
    <div className="flex items-stretch gap-1.5">
      <div className="w-11 shrink-0 pr-1 pt-3 text-right text-sm tabular-nums text-foreground/80">
        {gap.start}
      </div>
      <div
        ref={drop.setNodeRef}
        onDragOver={(event) => {
          if (!isConceptDrag(event)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }}
        onDrop={(e) => onDrop(e, gap)}
        className={cn(
          "flex flex-1 items-center justify-between gap-3 rounded-xl border border-dashed border-slate-400/70 glass-slate px-3 py-2.5 text-sm text-slate-900",
          drop.isOver && "border-primary ring-2 ring-primary/50",
        )}
      >
        <span className="font-semibold">{formatDuration(gap.durationMinutes)}</span>
        {onFillGap ? (
          <AsyncButton
            size="sm"
            variant="ghost"
            onClick={async (e) => {
              e.stopPropagation();
              await onFillGap(gap.start, gap.end);
            }}
            loadingText={t("live:gapFill.loading")}
            className="min-h-11 rounded-full bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {t("planner:queueEditor.fillGap")}
          </AsyncButton>
        ) : null}
      </div>
    </div>
  );
}

/**
 * One compact pill for everything that holds a card back: lock, minimum
 * timer and a parent hourglass. Closed it only shows what is set (same width
 * as the old lock|timer pill); open it uses the chat menu glass.
 */
function DockPromiseMenu({
  item,
  activeTimer,
  durationMinutes,
  onToggleLock,
  timerControl,
}: {
  item: PlannerQueueItem;
  activeTimer: ActiveTimerSnapshot | null;
  durationMinutes: number;
  onToggleLock?: (itemId: string, nextLocked: boolean) => void;
  timerControl: ReactNode;
}) {
  const { t } = useTranslation(["planner"]);
  const ctx = useContext(DockPromiseContext);
  const promise = ctx?.byItem.get(item.id) ?? (item.conceptId ? ctx?.byConcept.get(item.conceptId as string) : undefined) ?? null;
  const [open, setOpen] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const toggle = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (open) { setOpen(false); return; }
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const up = window.innerHeight - r.bottom < 260;
      setPos(up ? { bottom: window.innerHeight - r.top + 8, right: window.innerWidth - r.right } : { top: r.bottom + 8, right: window.innerWidth - r.right });
    }
    setOpen(true);
  };
  const row = "focus-ring flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-base font-semibold text-elija-foreground hover:bg-elija-foreground/10";
  const canHourglass = !!ctx && !!item.conceptId && !item.isRoutine;
  const concept = { conceptId: item.conceptId ?? "", label: item.label, glyph: null as string | null };
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t("planner:queueEditor.holdMenuAria", { label: item.label })}
        className={cn(
          "focus-ring inline-flex h-11 shrink-0 items-center gap-1 rounded-full border px-3 shadow-sm transition-colors",
          item.isLocked || durationMinutes > 0 || activeTimer || promise
            ? "border-primary bg-primary text-primary-foreground"
            : "border-slate-200 bg-white text-slate-800 hover:bg-sky-50",
        )}
      >
        {item.isLocked ? <Lock className="h-4 w-4" /> : null}
        {activeTimer ? <TimerIcon className="h-4 w-4" /> : durationMinutes > 0 ? <span className="text-sm font-semibold tabular-nums">{durationMinutes}′</span> : null}
        {promise ? <HourglassIcon className="h-4 w-4" /> : null}
        {!item.isLocked && !activeTimer && durationMinutes <= 0 && !promise ? <LockOpen className="h-4 w-4" /> : null}
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && pos && typeof document !== "undefined"
        ? createPortal(
            <>
              <span className="fixed inset-0 z-[60]" aria-hidden onClick={(e) => { e.stopPropagation(); setOpen(false); }} />
              <div
                role="menu"
                className="talk-menu-glass fixed z-[61] w-64 rounded-3xl p-2"
                style={{ top: pos.top, bottom: pos.bottom, right: Math.max(8, pos.right) }}
                onClick={(e) => e.stopPropagation()}
              >
                {onToggleLock ? (
                  <button type="button" role="menuitemcheckbox" aria-checked={!!item.isLocked} className={row}
                    onClick={() => { onToggleLock(item.id, !item.isLocked); setOpen(false); }}>
                    {item.isLocked ? <Lock className="h-5 w-5" /> : <LockOpen className="h-5 w-5" />}
                    <span className="flex-1">{item.isLocked ? t("planner:queueEditor.holdUnlock") : t("planner:queueEditor.holdLock")}</span>
                  </button>
                ) : null}
                {timerControl ? (
                  <div className="flex min-h-12 items-center gap-3 rounded-2xl px-3 text-base font-semibold text-elija-foreground">
                    <TimerIcon className="h-5 w-5" />
                    <span className="flex-1">{t("planner:queueEditor.holdTimer")}</span>
                    <div className="rounded-full bg-white">{timerControl}</div>
                  </div>
                ) : null}
                {canHourglass ? (
                  <button type="button" role="menuitem" className={row}
                    onClick={() => { setOpen(false); setDrawer(true); }}>
                    <HourglassIcon className="h-5 w-5 text-amber-300" />
                    <span className="flex-1">{promise ? t("planner:queueEditor.holdHourglassEdit") : t("planner:queueEditor.holdHourglass")}</span>
                  </button>
                ) : null}
              </div>
            </>,
            document.body,
          )
        : null}
      {canHourglass && ctx ? (
        <WishPromiseDrawer
          open={drawer}
          onOpenChange={setDrawer}
          mode={promise ? "manage" : "timer"}
          concept={concept}
          messageId=""
          promise={promise}
          childName={ctx.childName}
          history={ctx.promises.list}
          create={(p) => ctx.promises.create({ ...p, plannedItemId: item.id })}
          update={(id, patch) => ctx.promises.update(id, { ...patch, plannedItemId: item.id })}
        />
      ) : null}
    </>
  );
}

function LiveNaviActionDock({
  item,
  actions,
  modeItem,
  onComplete,
  onEdit,
  onPatch,
  onToggleLock,
  onRemove,
  activeTimer,
  stop,
}: {
  item: PlannerQueueItem;
  actions: ReturnType<typeof resolveLiveNaviActions>;
  modeItem?: PlannerQueueItem;
  onComplete?: (itemId: string) => void;
  onEdit: () => void;
  onPatch?: (itemId: string, patch: Partial<PlannerQueueItem>) => void;
  onToggleLock?: (itemId: string, nextLocked: boolean) => void;
  onRemove?: (itemId: string) => Promise<unknown> | void;
  activeTimer?: ActiveTimerSnapshot | null;
  stop: (event: React.MouseEvent) => void;
}) {
  const { t } = useTranslation(["planner"]);
  const nightState = useKidNightState();
  const bedtimeFlagsDock = useBedtimeConceptIds();
  if (!modeItem && !actions.showComplete && !actions.showEdit && !actions.showRemove) return null;
  const durationMinutes = Math.max(0, Math.round((item.minDurationSeconds ?? 0) / 60));
  // While the Kid View night runs, the bedtime card is never ticked off here:
  // ticking would read as "night over". A note keeps AutoLog without ending it.
  const nightOnBed = nightState.active && isBedtimeActivity({
    isBedtime: item.conceptId ? bedtimeFlagsDock.get(item.conceptId) : null,
    label: item.label,
  });

  const lockButton = onToggleLock ? (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onToggleLock(item.id, !item.isLocked);
      }}
      aria-label={
        item.isLocked
          ? t("planner:queueEditor.unlockAria", { label: item.label })
          : t("planner:queueEditor.lockAria", { label: item.label })
      }
      aria-pressed={item.isLocked ? true : false}
      title={
        item.isLocked
          ? t("planner:queueEditor.lockedTitle")
          : t("planner:queueEditor.lockToPreventTitle")
      }
      className={cn(
        "focus-ring inline-flex h-11 w-11 shrink-0 items-center justify-center transition-colors",
        item.isLocked
          ? "rounded-l-full rounded-r-none bg-primary text-primary-foreground hover:bg-primary/90"
          : "rounded-full text-slate-800 hover:bg-sky-50",
      )}
    >
      {item.isLocked ? <Lock className="h-4 w-4" /> : <LockOpen className="h-4 w-4" />}
    </button>
  ) : null;
  const timerControl = activeTimer ? (
    <div className="flex h-11 shrink-0 items-center rounded-full bg-primary px-2 text-primary-foreground [&_circle:last-child]:!text-primary-foreground [&_span]:!text-primary-foreground">
      <ActiveTimerCell
        startedAt={activeTimer.startedAt}
        durationSeconds={activeTimer.durationSeconds}
        size={28}
      />
    </div>
  ) : onPatch ? (
    <NumberDrawerField
      variant="duration"
      value={durationMinutes || null}
      onChange={(value) => {
        const minutes = typeof value === "number" ? value : 0;
        onPatch(item.id, { minDurationSeconds: Math.max(0, minutes) * 60 });
      }}
      min={0}
      max={240}
      step={1}
      unit={t("planner:queueEditor.minutesUnit")}
      clearable
      label={t("planner:queueEditor.timerShort")}
      title={t("planner:queueEditor.timer")}
      placeholder={t("planner:queueEditor.timerPlaceholder")}
      compact
      iconOnlyWhenEmpty
      triggerClassName={cn(
        "h-11 min-w-11 shrink-0 justify-center gap-1 rounded-full border-0 px-3 text-base font-semibold shadow-none transition-colors",
        durationMinutes > 0
          ? "bg-sky-100 text-sky-900 hover:bg-sky-200 hover:text-sky-900"
          : "bg-transparent text-slate-800 hover:bg-sky-50 hover:text-slate-800",
      )}
    />
  ) : null;

  return (
    <div
      data-live-action-dock=""
      className="relative isolate flex min-h-16 items-center gap-2 overflow-hidden rounded-b-xl border-t border-slate-200/80 bg-slate-50/95 px-2 py-2 shadow-[inset_0_1px_0_0_var(--border)] backdrop-blur-md"
      onClick={stop}
      role="toolbar"
      aria-label={t("planner:queueEditor.quickActions", { label: item.label })}
    >
      {actions.showEdit ? (
        <Button
          type="button"
          size="icon"
          variant="outline"
          onClick={(event) => {
            event.stopPropagation();
            onEdit();
          }}
          className="h-11 w-11 shrink-0 rounded-full border-slate-200 bg-slate-50 text-slate-800 shadow-sm transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground"
          aria-label={t("planner:queueEditor.editActivityAria", { label: item.label })}
          title={t("planner:queueEditor.editAction")}
        >
          <Pencil className="h-5 w-5" />
        </Button>
      ) : null}
      {modeItem ? <LiveModeButton item={modeItem} /> : null}
      <div className="ml-auto flex items-center gap-2">
        {onToggleLock || onPatch || activeTimer ? (
          <DockPromiseMenu
            item={item}
            activeTimer={activeTimer ?? null}
            durationMinutes={durationMinutes}
            onToggleLock={onToggleLock}
            timerControl={timerControl}
          />
        ) : null}
        {actions.showComplete && nightOnBed ? (
          <NightNoteButton itemId={item.id} label={item.label} />
        ) : actions.showComplete ? (
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={(event) => {
              event.stopPropagation();
              onComplete?.(item.id);
            }}
            className="h-11 w-11 shrink-0 rounded-full border-emerald-200 bg-slate-50 text-emerald-700 shadow-sm transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground"
            aria-label={t("planner:queueEditor.markCompleteAria", { label: item.label })}
            title={t("planner:queueEditor.markCompleteTitle")}
          >
            <Check className="h-5 w-5" />
          </Button>
        ) : null}
        {actions.showRemove && onRemove ? (
          <AsyncButton
            type="button"
            size="icon"
            variant="outline"
            onClick={(event) => {
              event.stopPropagation();
              return onRemove(item.id);
            }}
            className="h-11 w-11 shrink-0 rounded-full border-rose-200 bg-slate-50 text-rose-700 shadow-sm transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground"
            aria-label={t("planner:queueEditor.removeAria", { label: item.label })}
            title={t("planner:queueEditor.removeTitle")}
          >
            <Trash2 className="h-5 w-5" />
          </AsyncButton>
        ) : null}
      </div>
    </div>
  );
}

/** Pure focus remote, available only on the current activity. Night stays separate. */
function LiveModeButton({ item }: { item: PlannerQueueItem }) {
  const { t } = useTranslation(["planner", "live"]);
  const night = useKidNightState();
  const { kidFocus, commandKidFocus } = useLiveState();
  const bedtimeFlags = useBedtimeConceptIds();
  const bedtime = isBedtimeActivity({ isBedtime: item.conceptId ? bedtimeFlags.get(item.conceptId) : null, label: item.label });
  const focusOn = kidFocus ? parentFocusOpen(kidFocus) : false;
  const on = bedtime ? night.active : focusOn;
  const label = bedtime
    ? t(night.active ? "planner:queueEditor.mode.nightActive" : "planner:queueEditor.mode.nightStart")
    : t(focusOn ? "planner:queueEditor.mode.focusEnd" : "planner:queueEditor.mode.focusStart");
  return (
    <AsyncButton
      type="button" size="icon" variant="outline"
      aria-pressed={on} aria-label={label} title={label}
      onClick={async (event) => {
        event.stopPropagation();
        if (bedtime) {
          if (night.active) {
            document.querySelector("[data-kid-night-banner]")?.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
          }
          if (nightStartNeedsConfirm(berlinHHMMNow(new Date())) && !window.confirm(t("live:kidNight.confirmDayStart"))) return;
          await night.startNight();
          toast.success(t("live:kidNight.started"));
        } else {
          await commandKidFocus(!focusOn);
        }
      }}
      loadingText={null}
      errorToast={t("planner:queueEditor.mode.failed")}
      className={cn("focus-ring h-11 w-11 shrink-0 rounded-full border shadow-sm transition-colors duration-150",
        on ? bedtime ? "border-elija-night-ink bg-app-chrome text-elija-night-ink" : "border-primary bg-primary text-primary-foreground ring-2 ring-primary/30"
          : "border-border bg-background text-foreground hover:bg-primary hover:text-primary-foreground")}
    >
      {bedtime ? <Moon className={cn("h-5 w-5", on && "fill-current")} aria-hidden /> : <Focus className={cn("h-5 w-5", on && "stroke-[2.5]")} aria-hidden />}
    </AsyncButton>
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
    "focus-ring inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border shadow-sm transition-colors";
  return (
    <div className="flex shrink-0 items-center gap-1" onClick={stop}>
      {onToggleLock ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLock(item.id, !item.isLocked);
          }}
          aria-label={
            item.isLocked
              ? t("planner:queueEditor.unlockAria", { label: item.label })
              : t("planner:queueEditor.lockAria", { label: item.label })
          }
          aria-pressed={item.isLocked ? true : false}
          title={
            item.isLocked
              ? t("planner:queueEditor.lockedTitle")
              : t("planner:queueEditor.lockToPreventTitle")
          }
          className={cn(
            chip,
            item.isLocked
              ? "border-sky-200 bg-sky-100 text-sky-800 hover:bg-sky-200"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100",
          )}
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
          className={cn(chip, "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-100")}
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
          className={cn(chip, "border-rose-200 bg-white text-rose-700 hover:bg-rose-100")}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

/**
 * Expanded routine in the Live navi: the steps as calm rows. The current step
 * is highlighted, done steps are dimmed; delete only shows after tapping a
 * step. Ticking uses the same completion path as everywhere else, so the
 * server's "all steps done → routine done" cascade keeps working.
 */
/** Live → master: push today's routine steps into the saved routine. */
function RoutineSyncForward({ plannedDayItemId }: { plannedDayItemId: string }) {
  const { t } = useTranslation(["planner"]);
  const syncFn = useServerFn(syncRoutineFromDayItemFn);
  return (
    <div className="mt-2 rounded-2xl bg-white/80 p-4 text-slate-900 ring-1 ring-slate-900/10">
      <p className="text-base text-slate-700">{t("planner:routineSteps.syncLiveHelp")}</p>
      <AsyncButton
        onClick={async () => {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) throw new Error("no-session");
          await syncFn({ data: { accessToken, plannedDayItemId } });
        }}
        successToast={t("planner:routineSteps.synced")}
        errorToast={(e) => String(e instanceof Error ? e.message : e)}
        className="mt-3 min-h-11 rounded-full bg-slate-900 px-4 text-sm font-semibold text-slate-50"
      >
        {t("planner:routineSteps.syncLive")}
      </AsyncButton>
    </div>
  );
}

function RoutineStepList({
  steps,
  frozen,
  sortable = false,
  routineIsNow,
  onCompleteStep,
  onRemoveStep,
  stop,
}: {
  steps: PlannerQueueItem[];
  frozen: boolean;
  /** Live: steps get a grip and can leave / reorder (same DndContext). */
  sortable?: boolean;
  routineIsNow: boolean;
  onCompleteStep?: (itemId: string) => void;
  onRemoveStep?: (itemId: string) => Promise<unknown> | void;
  stop: (e: React.MouseEvent) => void;
}) {
  const { t } = useTranslation(["planner"]);
  const doneCount = steps.filter((s) => s.status === "completed").length;
  const currentId = routineIsNow
    ? (steps.find((s) => s.status !== "completed" && !s.vetoedAt)?.id ?? null)
    : null;
  return (
    <div
      onClick={stop}
      className="flex flex-col gap-2 border-t border-slate-900/10 bg-white/50 px-3 pb-3 pt-2 text-slate-900 backdrop-blur-sm"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">
        {t("planner:routineSteps.progress", { done: doneCount, total: steps.length })}
      </p>
      <SortableContext items={steps.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-1.5">
          {steps.map((step) => (
            <RoutineStepCard
              key={step.id}
              step={step}
              current={step.id === currentId}
              frozen={frozen}
              sortable={sortable}
              onCompleteStep={onCompleteStep}
              onRemoveStep={onRemoveStep}
            />
          ))}
        </ul>
      </SortableContext>
    </div>
  );
}

function RoutineStepCard({
  step,
  current,
  frozen,
  sortable = false,
  onCompleteStep,
  onRemoveStep,
}: {
  step: PlannerQueueItem;
  current: boolean;
  frozen: boolean;
  sortable?: boolean;
  onCompleteStep?: (itemId: string) => void;
  onRemoveStep?: (itemId: string) => Promise<unknown> | void;
}) {
  const { t } = useTranslation(["planner"]);
  const chip = useEnergyChip(step.plannedDayItemId, step.id);
  const done = step.status === "completed";
  const vetoed = Boolean(step.vetoedAt);
  const delta = vetoed ? 0 : (chip?.delta ?? 0);
  const canDrag = sortable && !frozen && !done && !vetoed;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: step.id, disabled: !canDrag });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        isDragging && "relative z-10 opacity-80",
        "flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-900/10 px-2 py-1 shadow-sm",
        surfaceClassForDelta(delta),
        current && "ring-2 ring-primary/50",
        done && "opacity-60",
      )}
    >
      {canDrag ? (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={t("planner:routineSteps.moveAria", { label: step.label, defaultValue: "{{label}} verschieben" })}
          className="flex h-11 w-8 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing"
        >
          <GripVertical className="h-5 w-5" aria-hidden />
        </button>
      ) : frozen && !done ? (
        <Lock
          className="h-4 w-4 shrink-0 text-slate-700"
          aria-label={t("planner:routineSteps.locked", { defaultValue: "Diese Routine ist abgeschlossen." })}
        />
      ) : null}
      <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2">
        <UniversalIcon
          source={universalSourceFromPlannerItem(step)}
          size="sm"
          crop
          className="!h-9 !w-9 shrink-0 rounded-lg !p-0"
        />
        <span
          className={cn("truncate text-base font-medium text-slate-900", done && "line-through")}
        >
          <LocalizedLabel entity="saved_routine_item" id={null} text={step.label} />
        </span>
        <EnergyImpactChip
          delta={delta}
          label={t("planner:energy.chipAria", { label: step.label, value: delta })}
          className="ml-auto shrink-0"
        />
      </div>
      {!frozen && onRemoveStep && !done && !vetoed ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => void onRemoveStep(step.id)}
          aria-label={t("planner:routineSteps.removeAria", { label: step.label })}
          className="shrink-0 text-rose-700 hover:bg-rose-100"
        >
          <Trash2 className="h-5 w-5" aria-hidden />
        </Button>
      ) : null}
      {done ? (
        <Check
          className="h-5 w-5 shrink-0 text-emerald-700"
          aria-label={t("planner:queueEditor.doneBadge")}
        />
      ) : !vetoed && !frozen && onCompleteStep ? (
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => onCompleteStep(step.id)}
          aria-label={t("planner:routineSteps.completeAria", { label: step.label })}
          className="shrink-0 border-emerald-600/40 bg-white text-emerald-700 hover:bg-emerald-50"
        >
          <Check className="h-5 w-5" aria-hidden />
        </Button>
      ) : null}
    </li>
  );
}

function RoutineRow({
  row,
  children,
  onOpen,
  onEdit,
  onComplete,
  onToggleLock,
  onRemove,
  isPast = false,
  isCompleted = false,
  isVetoed = false,
  isFrozen = false,
  isNowAnchor = false,
  naviMode = false,
  selected = false,
  expanded = false,
  onSelect,
  onCollapse,
  onCompleteStep,
  childPhotoUrl,
  onDrop,
}: {
  row: WaterfallRow;
  children: PlannerQueueItem[];
  onOpen: () => void;
  onEdit: () => void;
  onComplete?: (itemId: string) => void;
  onToggleLock?: (itemId: string, nextLocked: boolean) => void;
  onRemove?: (itemId: string) => Promise<unknown> | void;
  isPast?: boolean;
  isCompleted?: boolean;
  isVetoed?: boolean;
  isFrozen?: boolean;
  isNowAnchor?: boolean;
  naviMode?: boolean;
  selected?: boolean;
  expanded?: boolean;
  onSelect?: () => void;
  onCollapse?: () => void;
  /** Tick a single step from the expanded Live card. */
  onCompleteStep?: (itemId: string) => void;
  childPhotoUrl?: string | null;
  onDrop: (e: React.DragEvent, position: "before" | "after") => void;
}) {
  const { t } = useTranslation(["planner"]);
  const reduceMotion = useReducedMotion();
  const item = row.item;
  const energyChip = useEnergyChip(item.plannedDayItemId, item.id);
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
  const visualState = resolveTimelineVisualState({
    isNow: isNowAnchor,
    isCompleted,
    isVetoed,
    isPast,
    isFrozen,
  });
  const naviActions = resolveLiveNaviActions({
    visualState,
    selected,
    readOnly: !naviMode,
    vetoed: isVetoed,
    canComplete: Boolean(onComplete && item.status !== "completed"),
    canRemove: Boolean(onRemove),
  });
  // Only history (done/vetoed) fades; open rows always show the living activity.
  // Opaque always: docked history cards must hide the chat scrolling below.
  const rowOpacity = 1;
  function edgeFromEvent(e: React.DragEvent): "before" | "after" {
    const rect = e.currentTarget.getBoundingClientRect();
    return e.clientY < rect.top + rect.height / 2 ? "before" : "after";
  }
  return (
    <motion.div
      layout={reduceMotion ? false : "position"}
      animate={{ opacity: rowOpacity, scale: visualState === "done" ? 0.995 : 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.24, ease: "easeOut" }}
      ref={setNodeRef}
      style={style}
      data-planner-row-id={row.item.id}
      data-energy-prediction-phase={visualState === "now" ? "now" : visualState === "future" ? "forecast" : "earlier"}
      data-now-anchor={isNowAnchor ? "true" : undefined}
      className={cn(
        "min-w-0 transition-opacity",
        naviMode && "md:ml-8 md:w-[calc(100%-2rem)]",
        isDragging && "z-10 opacity-80",
        // QUEUE-FIRST INVARIANT: render-only dim, never gates interaction.
        visualState === "done" && "saturate-50",
      )}
    >
      <div className="flex items-stretch gap-1.5">
        <TimeRail row={row} childItems={children} isNowAnchor={isNowAnchor} />
        <div
          role="button"
          tabIndex={0}
          onClick={naviMode ? (expanded ? onCollapse : onSelect) : onOpen}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (naviMode && expanded && onCollapse) onCollapse();
              else if (naviMode && onSelect) onSelect();
              else onOpen();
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
            "relative flex min-w-0 flex-1 cursor-pointer flex-col overflow-hidden rounded-2xl border border-zinc-200 shadow-sm transition-[border-color,box-shadow,filter] hover:brightness-[0.98]",
            ROUTINE_BG[color],
            visualState === "done" && "!border-slate-300 !bg-slate-200",
            visualState === "now" && "min-h-[88px] border-primary shadow-lg ring-2 ring-primary/20",
            selected &&
              visualState !== "now" &&
              "border-primary/70 shadow-md ring-2 ring-primary/20",
            dropEdge && "ring-2 ring-primary border-primary",
            dropEdge === "before" && "shadow-[inset_0_3px_0_0_hsl(var(--primary))]",
            dropEdge === "after" && "shadow-[inset_0_-3px_0_0_hsl(var(--primary))]",
          )}
        >
          <div className="flex min-h-[72px] min-w-0 flex-1 flex-col gap-2 px-3 py-3">
            {/* Top row: title + actions + chevron */}
            <div className="flex min-w-0 items-center gap-2">
              <p
                className={cn(
                  "line-clamp-2 min-w-0 flex-1 text-base font-bold leading-snug",
                  (isCompleted || isVetoed) && "line-through decoration-2",
                )}
              >
                <LocalizedLabel id={item.conceptId} text={item.label} />
              </p>
              {(isCompleted || isVetoed) && item.isOlderVersion ? <OlderVersionHint /> : null}
              {isCompleted ? (
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-600/20 px-1.5 py-0.5 text-sm font-semibold text-emerald-800"
                  aria-label={t("planner:queueEditor.doneBadge")}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden />
                  {t("planner:queueEditor.doneBadge")}
                </span>
              ) : null}
              {isVetoed ? (
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-600/20 px-1.5 py-0.5 text-sm font-semibold text-rose-800"
                  aria-label={t("planner:queueEditor.vetoBadge")}
                >
                  {childPhotoUrl ? (
                    <img
                      src={childPhotoUrl}
                      alt=""
                      className="h-5 w-5 rounded-full object-cover ring-1 ring-white/70"
                      loading="lazy"
                    />
                  ) : (
                    <X className="h-3.5 w-3.5" aria-hidden />
                  )}
                  {t("planner:queueEditor.vetoBadge")}
                </span>
              ) : null}

              {energyChip ? (
                <span
                  className={cn(
                    "inline-flex min-h-8 shrink-0 items-center rounded-full px-2 text-sm font-bold tabular-nums",
                    chipClassForDelta(energyChip.delta),
                    energyChip.isTippingPoint && "ring-1 ring-energy-low",
                  )}
                  aria-label={t("planner:routineSteps.energySumAria", {
                    label: item.label,
                    value: energyChip.delta,
                  })}
                  title={t("planner:routineSteps.energySumAria", {
                    label: item.label,
                    value: energyChip.delta,
                  })}
                >
                  {t("planner:routineSteps.energySum", {
                    value: signedEnergyLabel(energyChip.delta),
                  })}
                </span>
              ) : null}
              {naviMode && expanded ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onCollapse?.();
                  }}
                  className="focus-ring inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/65 text-slate-800 shadow-sm hover:bg-white"
                  aria-label={t("planner:routineSteps.collapseAria", { label: item.label })}
                  title={t("planner:routineSteps.collapse")}
                >
                  <ChevronUp className="h-5 w-5" aria-hidden />
                </button>
              ) : null}
              {!naviMode ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpen();
                  }}
                  className="shrink-0 rounded-full p-1 opacity-70 hover:bg-white/40 hover:opacity-100"
                  aria-label={t("planner:queueEditor.editRoutineContainerAria")}
                  title={t("planner:queueEditor.editRoutineContainerAria")}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : null}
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
              <div className="flex w-full flex-nowrap items-center gap-1.5 overflow-hidden [mask-image:linear-gradient(to_right,black_75%,transparent_100%)]">
                {visible.length === 0 ? (
                  <span className="pl-3 text-sm opacity-60">
                    {t("planner:queueEditor.emptyTapAdd")}
                  </span>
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
          {naviMode && expanded && children.length > 0 ? (
            <RoutineStepList
              steps={children}
              frozen={isFrozen}
              sortable={naviMode && !isFrozen}
              routineIsNow={visualState === "now"}
              onCompleteStep={onCompleteStep}
              onRemoveStep={onRemove}
              stop={stop}
            />
          ) : null}
          {naviMode &&
          (isNowAnchor || naviActions.showComplete || naviActions.showEdit || naviActions.showRemove) ? (
            <LiveNaviActionDock
              item={item}
              actions={naviActions}
              modeItem={isNowAnchor ? children.find((child) => child.status !== "completed" && !child.vetoedAt) : undefined}
              onComplete={onComplete}
              onEdit={onEdit}
              onToggleLock={onToggleLock}
              onRemove={onRemove}
              stop={stop}
            />
          ) : null}
        </div>
      </div>
    </motion.div>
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
    <div className="flex w-full min-w-0 flex-col gap-1.5 text-sm font-semibold text-foreground">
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
  // Registered as a droppable too, so a card lifted with the plan's own drag
  // mechanic has a target on a still-empty day.
  const { setNodeRef, isOver: dndOver } = useDroppable({ id: "empty-day" });
  return (
    <div
      ref={setNodeRef}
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
        isOver || dndOver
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
      <p className="text-sm opacity-75">
        {t("planner:queueEditor.emptyHint", {
          defaultValue: "Drag an activity from the toolbox above",
        })}
      </p>
    </div>
  );
}

/**
 * EnergyAnchorPill — inline protocol marker for a manual energy tap.
 * Everything above it is history contained in the observation; everything
 * below is projected from it.
 */
function EnergyAnchorPill({
  time,
  level,
  delta,
  onUndo,
}: {
  time: string;
  level: number;
  delta: number;
  onUndo?: () => void;
}) {
  const { t } = useTranslation(["planner"]);
  return (
    <div className="my-1 flex justify-end px-2">
      <EnergyBookingPill
        points={delta}
        label={t("planner:energy.anchorPill", { time, level })}
        undoLabel={t("planner:energy.undoAnchor")}
        onUndo={onUndo}
        icon={<Hand className="h-4 w-4" aria-hidden />}
        meta={time}
      />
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
      <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 text-sm font-semibold text-primary ring-1 ring-primary/30">
        <Clock className="h-3 w-3" aria-hidden />
        {t("planner:nowLine.jumpLabel", { defaultValue: "Jump to now" })}
        <ArrowDown className="h-3 w-3" aria-hidden />
      </div>
      <div className="h-px flex-1 bg-primary/40" />
    </div>
  );
}

/**
 * Chat-like "load earlier": the day before Now is not rendered on open. An
 * upward pull at the top edge shows a small spinner, then reveals it.
 * Keyboard/screen-reader users get a focusable button (never required).
 */
function LivePastPull({
  count,
  onReveal,
  preview,
}: {
  count: number;
  onReveal: () => void;
  preview?: ReactNode;
}) {
  const { t } = useTranslation(["planner"]);
  const [loading, setLoading] = useState(false);
  const fired = useRef(false);
  useEffect(() => {
    let pull = 0;
    let touchY: number | null = null;
    let resetTimer = 0;
    const top = () => window.scrollY || document.scrollingElement?.scrollTop || 0;
    const trigger = () => {
      if (fired.current) return;
      fired.current = true;
      setLoading(true);
      window.setTimeout(onReveal, 380);
    };
    const add = (delta: number) => {
      pull += delta;
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        pull = 0;
      }, 500);
      if (shouldRevealPast({ scrollTop: top(), pullDistancePx: pull })) trigger();
    };
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0 && top() <= 2) add(-e.deltaY);
    };
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? null;
      pull = 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (touchY == null || y == null || top() > 2) return;
      if (y > touchY) {
        pull = y - touchY;
        if (shouldRevealPast({ scrollTop: top(), pullDistancePx: pull })) trigger();
      }
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      window.clearTimeout(resetTimer);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, [onReveal]);
  return (
    <div className="pb-1" data-live-past-pull="true">
      {preview ? (
        <div
          className="pointer-events-none relative mx-auto flex h-11 w-full select-none flex-col justify-end overflow-hidden md:max-w-4xl"
          style={{
            WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 55%)",
            maskImage: "linear-gradient(to bottom, transparent 0%, black 55%)",
          }}
          aria-hidden="true"
          inert
          data-live-past-preview="true"
        >
          {preview}
        </div>
      ) : (
        <div className="h-2" aria-hidden="true" />
      )}
      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-foreground/15" />
        <button
          type="button"
          onClick={() => {
            if (!fired.current) {
              fired.current = true;
              setLoading(true);
              window.setTimeout(onReveal, 120);
            }
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-semibold uppercase text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t("planner:nowLine.pastReveal")}
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          ) : (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden />
          )}
          {loading ? (
            t("planner:nowLine.pastLoading")
          ) : (
            <>
              <LiveCountPill count={count} ariaLabel={t("planner:nowLine.countBeforeAria", { count })} />
              {t("planner:nowLine.pastHint")}
            </>
          )}
        </button>
        <div className="h-px flex-1 bg-foreground/15" />
      </div>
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
        isRoutine ? ROUTINE_BG[color] : "bg-white",
      )}
      style={{ minHeight: 64, maxWidth: 420 }}
    >
      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-white/70">
        <UniversalIcon
          source={universalSourceFromPlannerItem(item)}
          size="md"
          className="!h-10 !w-10"
        />
      </div>
      <p className="truncate text-base font-bold text-zinc-900"><LocalizedLabel id={item.conceptId} text={item.label} /></p>
    </div>
  );
}

/**
 * The energy tag directly under the drawer title, so the parent sees what this
 * activity costs before scrolling to the editable field.
 */
function ItemEnergyHeaderTag({
  itemId,
  fallbackId,
}: {
  itemId: string | null;
  fallbackId?: string | null;
}) {
  const { t } = useTranslation(["planner"]);
  const chip = useEnergyChip(itemId, fallbackId);
  if (!chip) return null;
  return (
    <div className="flex items-center gap-2">
      <EnergyImpactChip
        delta={chip.delta}
        label={t("planner:energy.chipAria", {
          label: t("planner:energy.itemField.title"),
          value: chip.delta,
        })}
      />
      <span className="text-sm font-medium text-muted-foreground">
        {t(`planner:energy.modelV2.steps.${energyStepV2FromDelta(chip.delta)}`)}
      </span>
    </div>
  );
}

/**
 * DayItemFields — everything that belongs to THIS day's row: start time, pin,
 * estimated duration, timer, routine container, "make it a routine".
 *
 * Extracted so the day surfaces can hand these fields to the one shared
 * activity editor (see ActivityEditorHost) instead of keeping a second,
 * look-alike drawer alive.
 */
function DayItemFields({
  item,
  onPatch,
  activeTimer,
}: {
  item: PlannerQueueItem;
  onPatch: (id: string, patch: Partial<PlannerQueueItem>) => void;
  activeTimer?: ActiveTimerSnapshot | null;
}) {
  const { t } = useTranslation(["planner"]);
  const [anchorInfoOpen, setAnchorInfoOpen] = useState(false);
  return (
    <>
      <div className="flex min-w-0 items-end gap-2">
        <label className="min-w-0 flex-1 text-sm font-semibold text-slate-700">
          <span className="sr-only">{t("planner:queueEditor.start")}</span>
          <NumberDrawerField
            variant="time"
            value={item.startTime ?? null}
            onChange={(v) =>
              onPatch(item.id, {
                startTime: v == null || v === "" ? undefined : (v as string),
              })
            }
            triggerClassName="h-11 w-full rounded-full border-slate-300 bg-white px-3 text-base text-slate-900"
          />
        </label>
        <button
          type="button"
          onClick={() => setAnchorInfoOpen(true)}
          className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-800"
          aria-label={t("planner:queueEditor.startAnchorInfoAria")}
        >
          <Info className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <Drawer open={anchorInfoOpen} onOpenChange={setAnchorInfoOpen}>
        <DrawerContent className="mx-auto max-w-md p-5">
          <DrawerTitle className="text-xl text-foreground">
            {t("planner:queueEditor.startAnchorInfoTitle")}
          </DrawerTitle>
          <p className="mt-2 text-base text-slate-700">
            {t("planner:queueEditor.startAnchorInfoBody")}
          </p>
          <label className="mt-5 flex min-h-11 items-center justify-between gap-3 rounded-2xl bg-slate-100 px-4 text-base font-semibold text-slate-900">
            <span>{t("planner:queueEditor.pinStart")}</span>
            <Switch
              checked={!!item.startTimeIsFixed}
              onCheckedChange={(checked) => onPatch(item.id, { startTimeIsFixed: !!checked })}
              aria-label={t("planner:queueEditor.pinStartHelp")}
            />
          </label>
        </DrawerContent>
      </Drawer>
      {activeTimer ? (
        <div className="flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/5 px-3 py-2.5">
          <ActiveTimerCell
            startedAt={activeTimer.startedAt}
            durationSeconds={activeTimer.durationSeconds}
          />
          <p className="min-w-0 text-sm font-semibold text-foreground">
            {t("planner:queueEditor.timer")}
          </p>
        </div>
      ) : null}
    </>
  );
}

/** History row shows an older activity version than exists today. */
function OlderVersionHint() {
  const { t } = useTranslation(["planner"]);
  return (
    <span className="shrink-0 self-center text-sm font-medium text-slate-600">
      {t("planner:history.olderVersion")}
    </span>
  );
}
