/**
 * Phase 7 — UnifiedDayTimeline
 * Single Apple-style timeline used by both the white "Plan" view
 * (/admin/queue) and the blue "Live" view (/admin/live).
 *
 * Reads from `planned_day_items` for the given planDate, mutates via the
 * Phase 7 planner mutation server fns, and subscribes to Supabase realtime
 * for instant cross-tab + cross-page sync (Plan ↔ Live).
 *
 * AI items render with the Elija logo next to the label. Touching an AI item flips
 * its source to "manual" + locks it server-side, so the next regenerate
 * never overwrites it (the bear emoji disappears automatically because
 * realtime echoes the new source back).
 */
import { TemplateAutoUpdateBubble } from "@/components/admin/templateAutoUpdate/TemplateAutoUpdateBubble";
import { DayAdjustEntry } from "@/components/admin/templateAutoUpdate/DayAdjustEntry";
import { StreakProtection } from "@/components/admin/live/StreakProtection";
import { TemplatePickBubble } from "@/components/admin/plan/TemplatePickBubble";
import { autoUpdateTimelinePlacement } from "@elija-os/core/planner/autoUpdateDayRefresh";
import { useKidNightState } from "@/hooks/useKidNightState";
import { readRoutineOrigin } from "@elija-os/core/planner/routineOrigin";
import { splitNightMessages } from "@elija-os/core/kid/nightMode";
import type { ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useTranslation } from "react-i18next";
import { clearChildVetoFn } from "@/lib/kid/childChoiceRpc.functions";
import { toast } from "sonner";

import { hasUnsavedItemId } from "@elija-os/core/planner/reorderIds";
import { topLevelCount } from "@elija-os/core/planner/appendPosition";
import { resolveLiveInsertIndex } from "@elija-os/core/planner/liveInsertTarget";

import { interceptSandboxBlocked } from "@/lib/demo/sandboxBlockedIntercept";
import { requestEnergyLedgerReload } from "@/lib/energy/ledgerChipStore";
import {
  applyItemLedgerMutation,
  applyLedgerMutation,
  getLedgerSnapshot,
  reloadLedger,
  subscribeLedger,
} from "@/lib/energy/energyLedgerStore";
import { buildEnergyAccount } from "@elija-os/core/energy/account";

import { SharedQueueEditor, type DropPayload } from "@/components/admin/SharedQueueEditor";
import { attachKidMessages } from "@elija-os/core/kid/messageAttach";
import { attachDayLogChips, type DayLogChip } from "@elija-os/core/dayFeed/logChip";
import {
  resolveAutoLogPrompt,
  shouldPulseAutoLogChip,
  type AutoLogKind,
} from "@elija-os/core/autolog/prompt";
import { ParentTalkerAudio } from "@/components/live/ParentTalkerAudio";
import { addDaysToDayKey } from "@elija-os/core/planner/dayRollover";
import { showKidMessagesOnTimeline, useKidMessages } from "@/lib/kid/useKidMessages";
import { useDayLog } from "@/lib/dayLog/useDayLog";
import { noteDayKeyFor } from "@elija-os/core/kid/carriedNoteDay";
import { AutoLogDrawer } from "@/components/live/AutoLogDrawer";
import { DayLogBoxes } from "@/components/live/DayLogBoxes";
import { DayLogDetailDrawer } from "@/components/live/DayLogDetailDrawer";
import { dispatchOpenDocument } from "@/components/admin/medical/MedicalDocumentDrawerProvider";
import { resolveAutoLogForItemFn } from "@/server/autolog.functions";
import { setEnergyManualLevelFn } from "@/server/energyLedger.functions";
import { BrainPlusButton } from "@/components/live/BrainPlusButton";

import { KidViewControlButton } from "@/components/admin/kidControl/KidViewControlDrawer";
import { LiveControlList, LiveControlRow } from "@/components/admin/LiveControlRow";
import { LiveSectionButton, LiveSectionGrid } from "@/components/admin/LiveSectionButton";
import { Brain, Plus, SlidersHorizontal } from "lucide-react";
import { LiveSectionMarker } from "@/components/live/LiveSectionMarker";
import { summarizeDayLogCounts } from "@elija-os/core/dayFeed/logChip";
import type { BuilderConcept } from "@/components/admin/BuilderBar";
import type { AvailableTag } from "@/components/admin/TagFilterBar";
import { supabase } from "@/integrations/supabase/client";
import {
  busHasNewerStamp,
  publishDayStamp,
  shouldApplyDayStamp,
  subscribeDayStamp,
  type DayStamp,
} from "@/lib/live/dayRevisionBus";

import type { PlannerQueueItem } from "@/types/elija";
import { normalizeDaySegment, type DaySegment } from "@/lib/planner/daySegments";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { leadingDebounce } from "@/lib/sync/leadingDebounce";
import {
  canRollbackOptimisticMutation,
  markItemCompleted,
  markRoutineCompleted,
} from "@/lib/planner/optimisticQueue";
import {
  addPlannedItemFn,
  completePlannedItemFn,
  getPlannedDayFn,
  patchPlannedItemFn,
  removePlannedItemFn,
  reorderPlannedDayFn,
  togglePlannedItemLockFn,
  undoCompletePlannedItemFn,
} from "@/server/plannerSync.functions";
import {
  aiFillGapsFn,
  clearPlannedDayFn,
  ensureBackboneBeforeAiFn,
  setPlannedDayClearedAtFn,
} from "@/server/dayPlanCore.functions";
import { DEMO_MASTER_FAMILY_ID } from "@/lib/demo/sandboxPolicy";
import { useElijaDayKey } from "@/lib/planner/useElijaDayKey";
import { useLiveState } from "@/lib/live/LiveStateProvider";
import { useElijaVoice } from "@/lib/voice/useElijaVoice";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AsyncButton } from "@/components/ui/async-button";
import { Trash2 } from "lucide-react";
import {
  completeRoutineParentFn,
  convertItemToRoutineFn,
  instantiateSavedRoutineFn,
  saveItemAsRoutineFn,
} from "@/server/plannerSync.functions";
import { useSavedRoutines } from "@/lib/admin/useSavedRoutines";

type PlannedDayItemMetadata = {
  symbol?: string;
  interest_bridge_for?: string;
  interest_tag?: string;
  carried_from_night?: boolean;
  carried_from_date?: string;
  injected_by?: string;
  [k: string]: unknown;
};

type PlannedDayItemRow = {
  id: string;
  position: number;
  day_segment: string;
  start_time: string | null;
  end_time: string | null;
  activity_concept_id: string | null;
  concept_key?: string | null;
  label: string;
  symbol: string | null;
  min_duration_seconds: number;
  estimated_duration_minutes?: number | null;
  start_time_is_fixed?: boolean | null;
  parent_item_id?: string | null;
  is_routine?: boolean | null;
  saved_routine_id?: string | null;
  routine_color?: string | null;
  source: "ai" | "template" | "manual" | "calendar";
  is_locked: boolean;
  ai_rationale?: string | null;
  completed_at?: string | null;
  /** Set when the child refused the card — the row survives as protocol. */
  child_vetoed_at?: string | null;
  metadata?: PlannedDayItemMetadata | null;
  /** Flat color attached server-side by `attachConceptColors` — see
   *  plannerSync.server.ts (planned_day_items has no FK to activity_concepts,
   *  so the PostgREST embed was replaced by a two-step batch fetch). */
  conceptColor?: string | null;
};

type PlannedDayPayload = {
  day: {
    id: string;
    plan_date: string;
    status: string;
    is_locked: boolean;
    cleared_at?: string | null;
    flow_revision?: number;
  } | null;
  items: PlannedDayItemRow[];
} | null;

const ALLOWED_CONCEPT_COLORS = ["blue", "pink", "mint", "peach", "lavender"] as const;

function rowToQueueItem(row: PlannedDayItemRow, idx: number): PlannerQueueItem {
  const meta = row.metadata ?? null;
  const rawColor = row.conceptColor;
  const conceptColor =
    typeof rawColor === "string" && (ALLOWED_CONCEPT_COLORS as readonly string[]).includes(rawColor)
      ? rawColor
      : null;
  return {
    id: row.id,
    plannedDayItemId: row.id,
    conceptId: row.concept_key ?? row.activity_concept_id ?? row.id,
    label: row.label,
    symbol: row.symbol ?? meta?.symbol ?? "□",
    status: row.completed_at ? "completed" : idx === 0 ? "active" : idx === 1 ? "next" : "later",
    vetoedAt: row.child_vetoed_at ?? null,
    position: idx,
    daySegment: normalizeDaySegment(row.day_segment),
    startTime: row.start_time ? row.start_time.slice(0, 5) : undefined,
    endTime: row.end_time ? row.end_time.slice(0, 5) : undefined,
    minDurationSeconds: row.min_duration_seconds ?? 0,
    estimatedDurationMinutes: row.estimated_duration_minutes ?? undefined,
    startTimeIsFixed: !!row.start_time_is_fixed,
    parentItemId: row.parent_item_id ?? null,
    isRoutine: !!row.is_routine,
    savedRoutineId: row.saved_routine_id ?? null,
    routineColor: row.routine_color ?? null,
    routineOrigin: readRoutineOrigin(row.metadata),
    conceptColor,
    isLocked: !!row.is_locked,
    source: row.source,
    aiRationale: row.ai_rationale ?? undefined,
    interestBridgeFor: meta?.interest_bridge_for ?? null,
    interestTag: meta?.interest_tag ?? null,
    noteDayKey: meta?.carried_from_night ? (meta.carried_from_date ?? null) : null,
    updatedAt: new Date().toISOString(),
  };
}

export type UnifiedDayTimelineProps = {
  planDate: string;
  theme?: "default" | "blue";
  /** "live" = full Lock/Complete/Delete; "plan" = Delete only (future days). */
  mode?: "live" | "plan";
  concepts: BuilderConcept[];
  availableTags: AvailableTag[];
  autoBootstrap?: boolean;
  familyId?: string | null;
  /** Rendered between the day plan and the Kid-View control box. */
  beforeControlBox?: ReactNode;
  /** Extra slim section buttons placed next to the Kinderansicht button. */
  afterControlButton?: ReactNode;
  renderLiveCommandBar?: (controls: { collapsed: boolean; toggle: () => void }) => ReactNode;
  nowFocusRequestKey?: number;
};

/** Imperative handle so parent routes can `await ref.current?.refresh()`
 *  after a template apply / template merge to guarantee the UI shows the
 *  new items BEFORE any modal/drawer auto-closes. */
export type UnifiedDayTimelineHandle = {
  refresh: () => Promise<void>;
  /** Opens the "Tagesplan leeren" confirmation (lives in the Tages-Engine). */
  openClearDay: () => void;
};

export const UnifiedDayTimeline = forwardRef<UnifiedDayTimelineHandle, UnifiedDayTimelineProps>(
  function UnifiedDayTimeline(
    {
      planDate,
      theme = "default",
      mode = "live",
      concepts,
      availableTags,
      autoBootstrap = false,
      familyId,
      beforeControlBox,
      afterControlButton,
      renderLiveCommandBar,
      nowFocusRequestKey = 0,
    },
    ref,
  ) {
    const { t, i18n } = useTranslation(["planner", "common"]);
    const loadDay = useServerFn(getPlannedDayFn);
    const patchFn = useServerFn(patchPlannedItemFn);
    const completeFn = useServerFn(completePlannedItemFn);
    const undoCompleteFn = useServerFn(undoCompletePlannedItemFn);
    const reorderFn = useServerFn(reorderPlannedDayFn);
    const addFn = useServerFn(addPlannedItemFn);
    const removeFn = useServerFn(removePlannedItemFn);
    const clearVetoFn = useServerFn(clearChildVetoFn);
    const lockFn = useServerFn(togglePlannedItemLockFn);
    const resolveAutoLogAskFn = useServerFn(resolveAutoLogForItemFn);
    const saveManualEnergyFn = useServerFn(setEnergyManualLevelFn);
    const ensureBackbone = useServerFn(ensureBackboneBeforeAiFn);
    const fillGap = useServerFn(aiFillGapsFn);
    const clearDayFn = useServerFn(clearPlannedDayFn);
    const setClearedAtFn = useServerFn(setPlannedDayClearedAtFn);
    const [clearOpen, setClearOpen] = useState(false);
    const [dayClearedAt, setDayClearedAt] = useState<string | null>(null);
    // "Today" = the day the live surfaces currently show. Ticks across the
    // 03:00 rollover and includes a parent look-ahead, so the live rows stay
    // live instead of degrading to a read-only past day.
    const dayKeyNow = useElijaDayKey();
    const { liveDayKey } = useLiveState();
    const voice = useElijaVoice({ surface: "parent" });
    const todayIso = liveDayKey ?? dayKeyNow;
    // Live: a pulled-forward tomorrow counts as today at once, before the
    // provider's liveDayKey catches up — no inbox/day-log flicker.
    const isToday = planDate === todayIso || (mode === "live" && planDate > dayKeyNow && planDate === addDaysToDayKey(dayKeyNow, 1));
    const convertRoutineFn = useServerFn(convertItemToRoutineFn);
    const instantiateFn = useServerFn(instantiateSavedRoutineFn);
    const saveAsRoutineFn = useServerFn(saveItemAsRoutineFn);
    const completeRoutineFn = useServerFn(completeRoutineParentFn);
    const {
      routines: savedRoutines,
      refresh: refreshSavedRoutines,
      remove: removeSavedRoutine,
    } = useSavedRoutines();

    const [rawItems, setItems] = useState<PlannerQueueItem[]>([]);
    // The public demo is a normal account with real rows — no overlay layer.
    const items = rawItems;
    // Passive read of the shared ledger snapshot (never triggers a fetch) —
    // just enough to place the manual-anchor pill in the protocol.
    const ledgerSnapshot = useSyncExternalStore(
      useCallback((listener: () => void) => subscribeLedger(planDate, listener), [planDate]),
      () => getLedgerSnapshot(planDate),
      () => getLedgerSnapshot(planDate),
    );
    const energyAnchor = useMemo(() => {
      const state = ledgerSnapshot.state;
      if (!state?.manualSetAt || state.manualLevel == null) return null;
      const account = buildEnergyAccount({
        startCharge: state.startCharge,
        anchor: { charge: state.manualLevel, at: state.manualSetAt },
        items: state.items.map((item) => ({
          id: item.id,
          parentId: item.parentId,
          isRoutine: item.isRoutine,
          label: item.label,
          startTime: item.startTime,
          completedAt: item.completedAt,
          vetoedAt: item.vetoedAt ?? null,
          energyDelta: item.delta,
        })),
      });
      return { level: state.manualLevel, at: state.manualSetAt, delta: account.correction };
    }, [ledgerSnapshot]);
    const undoEnergyAnchor = useCallback(async () => {
      const previous = getLedgerSnapshot(planDate).state;
      if (!previous?.manualSetAt || previous.manualLevel == null) return;
      applyLedgerMutation(planDate, { kind: "clearAnchor" });
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("energy-anchor-no-session");
        await saveManualEnergyFn({ data: { accessToken, planDate, level: null } });
        await reloadLedger(planDate);
      } catch {
        applyLedgerMutation(planDate, {
          kind: "anchor",
          charge: previous.manualLevel,
          at: previous.manualSetAt,
        });
        toast.error(t("planner:timeline.toast.undoFailed"));
      }
    }, [planDate, saveManualEnergyFn, t]);

    const itemsRef = useRef(rawItems);
    useEffect(() => {
      itemsRef.current = rawItems;
    }, [rawItems]);

    const pendingRef = useRef(false);
    const pendingCompletedRef = useRef(new Map<string, string>());
    const mutationSequenceRef = useRef(0);
    const refreshRequestRef = useRef(0);
    // (day id + revision), never the counter alone: the demo rebuild replaces
    // the day row and restarts the revision at 1, and a revision-only guard
    // then discarded the fresh day forever (stale ticked-off cards).
    const appliedStampRef = useRef<DayStamp | null>(null);

    // Race-guard: only one AI gap-fill at a time. Targeted (handleFillGap) wins
    // over whole-day (handleManualRegenerate); the latter no-ops if a targeted
    // call is in flight to avoid swallowing the user's bounded request.
    const aiInFlightRef = useRef<null | "targeted" | "manual">(null);
    const [bootstrapping, setBootstrapping] = useState(false);
    const bootstrappedRef = useRef(false);
    // Anti-FOES: only render the "Noch kein Plan…" empty state AFTER the first
    // refresh round-trip completes (success OR failure). Before that we render
    // a tiny timeline-row skeleton instead of flashing the empty-state copy.
    const [loadedOnce, setLoadedOnce] = useState(false);

    const refresh = useCallback(async () => {
      const requestId = ++refreshRequestRef.current;
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      try {
        const result = (await loadDay({ data: { accessToken, planDate } })) as PlannedDayPayload;
        const rows = (result?.items ?? []) as PlannedDayItemRow[];
        const stamp: DayStamp = {
          dayId: (result?.day?.id as string | undefined) ?? null,
          revision: Number(result?.day?.flow_revision ?? 0),
        };
        if (requestId < refreshRequestRef.current) return;
        if (!shouldApplyDayStamp(appliedStampRef.current, stamp)) return;
        const rebuilt =
          appliedStampRef.current !== null &&
          appliedStampRef.current.dayId !== null &&
          stamp.dayId !== null &&
          appliedStampRef.current.dayId !== stamp.dayId;
        appliedStampRef.current = stamp;
        publishDayStamp(familyId ?? null, stamp);
        // A rebuilt day shares no ids with the old one, so local tombstones
        // from the previous lineage must not filter the fresh rows.
        if (rebuilt) recentlyDeletedRef.current.clear();
        // Domain D — drop ghost rows that re-appear within the 5s tombstone window.
        const now = Date.now();
        for (const [id, until] of recentlyDeletedRef.current) {
          if (until < now) recentlyDeletedRef.current.delete(id);
        }

        const tombstoned = recentlyDeletedRef.current;
        const mapped = rows
          .slice()
          .sort((a, b) => a.position - b.position)
          .filter((r) => !tombstoned.has(r.id))
          .map(rowToQueueItem);
        for (const [id] of pendingCompletedRef.current) {
          if (mapped.some((item) => item.id === id && item.status === "completed")) {
            pendingCompletedRef.current.delete(id);
          }
        }
        const reconciled = mapped.map((item) => {
          const completedAt = pendingCompletedRef.current.get(item.id);
          return completedAt ? { ...item, status: "completed" as const, completedAt } : item;
        });
        setItems(reconciled);
        const clearedAt = result?.day?.cleared_at ?? null;
        setDayClearedAt(clearedAt);

        if (
          autoBootstrap &&
          isToday && // Rule A: auto-bootstrap is Live (today) only.
          !bootstrappedRef.current &&
          rows.length === 0 &&
          !result?.day?.is_locked &&
          !clearedAt
        ) {
          setBootstrapping(true);
          try {
            // New engine: lay down the Standardtag (if any) then strict gap-fill.
            // No legacy whole-day regenerator — destructive overwrites are gone.
            await ensureBackbone({ data: { accessToken, planDate } });
            await fillGap({ data: { accessToken, planDate } });
            // Only mark bootstrap done AFTER it succeeded; otherwise a transient
            // network error would permanently lock the empty-state on this mount.
            bootstrappedRef.current = true;
            // Re-fetch after bootstrap.
            const after = (await loadDay({ data: { accessToken, planDate } })) as PlannedDayPayload;
            const afterRows = (after?.items ?? []) as PlannedDayItemRow[];
            setItems(
              afterRows
                .slice()
                .sort((a, b) => a.position - b.position)
                .map(rowToQueueItem),
            );
            setDayClearedAt(after?.day?.cleared_at ?? null);
          } catch (err) {
            console.error("[UnifiedDayTimeline] bootstrap failed", err);
          } finally {
            setBootstrapping(false);
          }
        }
      } catch (err) {
        console.error("[UnifiedDayTimeline] refresh failed", err);
      } finally {
        setLoadedOnce(true);
      }
    }, [loadDay, planDate, autoBootstrap, ensureBackbone, fillGap, isToday, familyId]);

    // Cross-view safety net — see dayRevisionBus: the Kid View and this
    // protocol always converge on the highest revision either of them saw.
    useEffect(() => {
      if (!familyId || !isToday) return;
      if (busHasNewerStamp(familyId, appliedStampRef.current)) void refresh();
      return subscribeDayStamp(familyId, (stamp) => {
        const applied = appliedStampRef.current;
        if (!applied || applied.dayId !== stamp.dayId || stamp.revision > applied.revision) {
          void refresh();
        }
      });
    }, [familyId, isToday, refresh]);

    // The public demo rebuild replaces today's day row while a visitor is
    // looking at it. Coming back to the tab must therefore re-read the day
    // instead of trusting whatever the last realtime event left behind.
    useEffect(() => {
      if (!isToday) return;
      const onVisible = () => {
        if (document.visibilityState === "visible") void refresh();
      };
      document.addEventListener("visibilitychange", onVisible);
      return () => document.removeEventListener("visibilitychange", onVisible);
    }, [isToday, refresh]);

    // Expose refresh() to parents (e.g. apply-template flow awaits this so the
    // drawer only closes once the timeline shows the new rows).
    useImperativeHandle(ref, () => ({ refresh, openClearDay: () => setClearOpen(true) }), [refresh]);

    useEffect(() => {
      bootstrappedRef.current = false;
      void refresh();
    }, [refresh, planDate]);

    // Realtime: any change to planned_day_items for this family triggers a refetch.
    // Cheap and correct — server is canonical, no risk of clobbering optimistic edits.
    useEffect(() => {
      if (!familyId) return;
      const debounced = leadingDebounce(() => void refresh(), 300);
      const channel = supabase
        .channel(`planned-day-items:${familyId}:${planDate}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "planned_day_items",
            filter: `family_id=eq.${familyId}`,
          },
          () => {
            debounced.call();
          },
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "planned_days",
            filter: `family_id=eq.${familyId}`,
          },
          () => {
            debounced.call();
          },
        )
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "day_flow_events",
            filter: `family_id=eq.${familyId}`,
          },
          () => debounced.call(),
        )
        .subscribe();
      return () => {
        debounced.cancel();
        void supabase.removeChannel(channel);
      };
    }, [familyId, planDate, refresh]);

    const withMutation = useCallback(
      async <T,>(
        optimistic: PlannerQueueItem[],
        run: () => Promise<T>,
        errLabel: string,
        onError?: () => void,
      ) => {
        const prev = itemsRef.current;
        const startedAt = appliedStampRef.current;
        const mutationId = ++mutationSequenceRef.current;
        pendingRef.current = true;
        itemsRef.current = optimistic;
        setItems(optimistic);
        try {
          const r = await run();
          await refresh();
          // A new/changed row must get its energy chip and colour immediately —
          // the ledger is keyed by the real database ids the refetch just made
          // available.
          requestEnergyLedgerReload();
          return r;
        } catch (err) {
          onError?.();
          if (
            canRollbackOptimisticMutation(
              startedAt,
              appliedStampRef.current,
              mutationSequenceRef.current === mutationId,
            )
          ) {
            itemsRef.current = prev;
            setItems(prev);
          }
          if (!interceptSandboxBlocked(err)) {
            const detail = err instanceof Error ? err.message : String(err);
            toast.error(`${errLabel}: ${detail}`);
          }
          await refresh();
          return null;
        } finally {
          pendingRef.current = false;
        }
      },
      [refresh],
    );

    const flipAiTouchedToManual = useCallback(
      (next: PlannerQueueItem[], touchedId: string) =>
        next.map((it) =>
          it.id === touchedId && it.source === "ai"
            ? { ...it, source: "manual" as const, isLocked: true }
            : it,
        ),
      [],
    );

    const handleReorder = useCallback(
      (next: PlannerQueueItem[]) => {
        const renumbered = next.map((it, idx) => ({ ...it, position: idx }));
        const prevPos = new Map(itemsRef.current.map((it) => [it.id, it.position]));
        const prevSeg = new Map(itemsRef.current.map((it) => [it.id, it.daySegment]));
        // Mark items that changed position OR segment from AI → manual optimistically.
        const optimistic = renumbered.map((it) =>
          it.source === "ai" &&
          (prevPos.get(it.id) !== it.position || prevSeg.get(it.id) !== it.daySegment)
            ? { ...it, source: "manual" as const, isLocked: true }
            : it,
        );
        const ids = renumbered.map((i) => i.id);
        // A just-inserted row still has its optimistic id: the server would
        // reject the whole payload ("Invalid uuid"). Keep the visual order,
        // tell the parent to breathe for a second, and re-sync from the server.
        if (hasUnsavedItemId(ids)) {
          setItems(optimistic);
          toast.info(t("planner:timeline.toast.stillSaving"));
          void refresh();
          return;
        }
        const segmentChanges = renumbered.filter(
          (it) => prevSeg.get(it.id) && prevSeg.get(it.id) !== it.daySegment,
        );
        void withMutation(
          optimistic,
          async () => {
            const accessToken = await getFreshAccessToken();
            if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
            // Patch any segment changes first so the reorder lands on rows
            // already in the right bucket.
            for (const it of segmentChanges) {
              await patchFn({
                data: {
                  accessToken,
                  plannedDayItemId: it.id,
                  daySegment: it.daySegment,
                },
              });
            }
            return reorderFn({ data: { accessToken, planDate, orderedItemIds: ids } });
          },
          t("planner:timeline.toast.reorderFailed"),
        );
      },
      [reorderFn, patchFn, withMutation, refresh, planDate, t],
    );

    const handlePatch = useCallback(
      (itemId: string, patch: Partial<PlannerQueueItem>) => {
        const next = itemsRef.current.map((i) => (i.id === itemId ? { ...i, ...patch } : i));

        const optimistic = flipAiTouchedToManual(next, itemId);
        // v4 Dynamic Queue — DB CHECK: `start_time IS NULL OR start_time_is_fixed = true`.
        // Resolve the row's effective fixed flag (post-patch) and strip any
        // `startTime`/`endTime` from the wire when the row will be flexible.
        const existing = itemsRef.current.find((i) => i.id === itemId);
        const willBeFixed =
          "startTimeIsFixed" in patch ? !!patch.startTimeIsFixed : !!existing?.startTimeIsFixed;
        const safeStartTime = willBeFixed ? (patch.startTime ?? null) : null;
        const safeEndTime = willBeFixed ? (patch.endTime ?? null) : null;
        void withMutation(
          optimistic,
          async () => {
            const accessToken = await getFreshAccessToken();
            if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
            return patchFn({
              data: {
                accessToken,
                plannedDayItemId: itemId,
                ...("daySegment" in patch ? { daySegment: patch.daySegment } : {}),
                ...("startTime" in patch || "startTimeIsFixed" in patch
                  ? { startTime: safeStartTime ? `${safeStartTime}:00` : null }
                  : {}),
                ...("endTime" in patch || "startTimeIsFixed" in patch
                  ? { endTime: safeEndTime ? `${safeEndTime}:00` : null }
                  : {}),
                ...("minDurationSeconds" in patch
                  ? { minDurationSeconds: patch.minDurationSeconds ?? 0 }
                  : {}),
                ...("estimatedDurationMinutes" in patch
                  ? { estimatedDurationMinutes: patch.estimatedDurationMinutes ?? null }
                  : {}),
                ...("startTimeIsFixed" in patch
                  ? { startTimeIsFixed: !!patch.startTimeIsFixed }
                  : {}),
                ...("label" in patch && patch.label ? { label: patch.label } : {}),
                ...("symbol" in patch && patch.symbol ? { symbol: patch.symbol } : {}),
              },
            });
          },
          t("planner:timeline.toast.editFailed"),
        );
      },
      [patchFn, withMutation, flipAiTouchedToManual, t],
    );

    // Domain D — short-lived tombstone set used by `refresh()` to filter out
    // ghost rows that race back in via realtime echo or a backbone tick within
    // 5 s of a manual delete (routine children are the main offender).
    const recentlyDeletedRef = useRef<Map<string, number>>(new Map());

    const handleRemove = useCallback(
      (itemId: string) => {
        const target = itemsRef.current.find((i) => i.id === itemId);
        const isRoutineChild = !!target?.parentItemId;
        const next = itemsRef.current.filter((i) => i.id !== itemId);
        const prev = itemsRef.current;
        pendingRef.current = true;
        // Tombstone for 5 s — covers realtime echo + one bear tick window.
        recentlyDeletedRef.current.set(itemId, Date.now() + 5000);
        setItems(next);
        (async () => {
          try {
            const accessToken = await getFreshAccessToken();
            if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
            await removeFn({ data: { accessToken, plannedDayItemId: itemId } });
            await refresh();
          } catch (err) {
            setItems(prev);
            recentlyDeletedRef.current.delete(itemId);
            const detail = err instanceof Error ? err.message : String(err);
            toast.error(`${t("planner:timeline.toast.removeFailed")}: ${detail}`);
          } finally {
            // Routine children get a longer suppression window because the
            // bear-agent's backbone re-instantiation tick can otherwise resurrect
            // a freshly-deleted child before our delete propagates everywhere.
            window.setTimeout(
              () => {
                pendingRef.current = false;
              },
              isRoutineChild ? 1500 : 400,
            );
          }
        })();
      },
      [removeFn, refresh, t],
    );

    // Protocol hygiene: a mis-tapped veto must be removable. The row stays
    // deleted; we only drop the veto stamp that keeps the tombstone visible.
    const handleClearVeto = useCallback(
      (itemId: string) => {
        const prev = itemsRef.current;
        setItems(prev.filter((i) => i.id !== itemId));
        (async () => {
          try {
            const accessToken = await getFreshAccessToken();
            if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
            await clearVetoFn({ data: { accessToken, plannedDayItemId: itemId } });
            await refresh();
          } catch (err) {
            setItems(prev);
            const detail = err instanceof Error ? err.message : String(err);
            toast.error(`${t("planner:timeline.toast.removeFailed")}: ${detail}`);
          }
        })();
      },
      [clearVetoFn, refresh, t],
    );

    const handleToggleLock = useCallback(
      (itemId: string, nextLocked: boolean) => {
        const next = itemsRef.current.map((i) =>
          i.id === itemId
            ? {
                ...i,
                isLocked: nextLocked,
                source: nextLocked && i.source === "ai" ? ("manual" as const) : i.source,
              }
            : i,
        );
        void withMutation(
          next,
          async () => {
            const accessToken = await getFreshAccessToken();
            if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
            return lockFn({
              data: { accessToken, plannedDayItemId: itemId, isLocked: nextLocked },
            });
          },
          t("planner:timeline.toast.lockToggleFailed"),
        );
      },
      [lockFn, withMutation, t],
    );

    /* ---------------------------------------------------------------- */
    /* "The day asks" — one question in the moment of ticking off        */
    /* ---------------------------------------------------------------- */
    const [autoLogAsk, setAutoLogAsk] = useState<{
      itemId: string | null;
      /** null = the question level itself (Brain +), free choice. */
      kind: AutoLogKind | null;
      label: string;
      /** Family default: talker voice already on when the drawer opens. */
      voice: boolean;
      /** Family default: quiet seconds before the drawer closes itself. */
      idleCloseSeconds: number;
    } | null>(null);
    const [skippedAsks, setSkippedAsks] = useState<
      Array<{ itemId: string; kind: AutoLogKind; at: number }>
    >([]);
    const [askTick, setAskTick] = useState(0);
    const askAnsweredRef = useRef(false);
    const conceptsRef = useRef(concepts);
    useEffect(() => {
      conceptsRef.current = concepts;
    }, [concepts]);

    const askAfterComplete = useCallback(
      (itemId: string) => {
        if (mode !== "live") return;
        const item = itemsRef.current.find((i) => i.id === itemId);
        if (!item) return;
        /* Cheap local pre-check first: no question on this activity means no
         * server round trip at all. */
        const concept = conceptsRef.current.find((c) => c.conceptId === item.conceptId);
        /* Only skip the round trip when we KNOW this activity carries no question.
         * An activity we cannot match locally (freshly added, renamed key) must
         * still be asked — otherwise a configured question silently never comes. */
        let localKind: AutoLogKind | null = null;
        if (concept) {
          const prompt = resolveAutoLogPrompt({
            autologKind: concept.autologKind ?? null,
            autologEnabled: concept.autologEnabled,
          });
          if (!prompt) return;
          localKind = prompt.kind;
          askAnsweredRef.current = false;
          setAutoLogAsk({
            itemId,
            kind: prompt.kind,
            label: item.label,
            voice: false,
            idleCloseSeconds: 0,
          });
        }
        /* The family switch and the family's voice / quiet-close defaults live in
         * the settings, not in the concept — so the server has the last word here,
         * exactly like in the kid view. */
        void (async () => {
          try {
            const accessToken = await getFreshAccessToken();
            if (!accessToken) return;
            const resolved = await resolveAutoLogAskFn({
              data: { accessToken, plannedDayItemId: itemId },
            });
            if (!resolved.kind) {
              if (localKind) setAutoLogAsk(null);
              return;
            }
            askAnsweredRef.current = false;
            const kind = resolved.kind;
            setAutoLogAsk({
              itemId,
              kind,
              label: resolved.label ?? item.label,
              voice: resolved.voiceDefault,
              idleCloseSeconds: resolved.idleCloseSeconds,
            });
            /* The quiet place under the card exists from this second on — even if
             * the drawer is never seen, swiped away or closed unanswered. It is
             * only removed once the question is actually answered. */
            setSkippedAsks((prev) =>
              prev.some((entry) => entry.itemId === itemId)
                ? prev
                : [...prev, { itemId, kind, at: Date.now() }],
            );
          } catch {
            /* A question that cannot be resolved is simply not asked. */
          }
        })();
      },
      [mode, resolveAutoLogAskFn],
    );

    const openResolvedAutoLog = useCallback(
      async (itemId: string) => {
        const item = itemsRef.current.find((candidate) => candidate.id === itemId);
        const concept = item
          ? conceptsRef.current.find((candidate) => candidate.conceptId === item.conceptId)
          : null;
        const prompt = concept
          ? resolveAutoLogPrompt({
              autologKind: concept.autologKind ?? null,
              autologEnabled: concept.autologEnabled,
            })
          : null;
        askAnsweredRef.current = false;
        setAutoLogAsk({
          itemId,
          kind: prompt?.kind ?? null,
          label: item?.label ?? "",
          voice: false,
          idleCloseSeconds: 0,
        });
        try {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) return;
          const resolved = await resolveAutoLogAskFn({
            data: { accessToken, plannedDayItemId: itemId },
          });
          askAnsweredRef.current = false;
          setAutoLogAsk({
            itemId,
            /* No question configured? Then the free choice opens — the place
               under a card must always lead somewhere. */
            kind: resolved.kind ?? null,
            label: resolved.label ?? item?.label ?? "",
            voice: resolved.voiceDefault,
            idleCloseSeconds: resolved.idleCloseSeconds,
          });
        } catch {
          /* The already-open local drawer remains usable without defaults. */
        }
      },
      [resolveAutoLogAskFn],
    );

    // A skipped chip pulses only for a while; this keeps that decision fresh.
    useEffect(() => {
      if (!skippedAsks.length) return;
      const id = window.setInterval(() => setAskTick((n) => n + 1), 10_000);
      return () => window.clearInterval(id);
    }, [skippedAsks.length]);

    const handleComplete = useCallback(
      (itemId: string) => {
        const completedAt = new Date().toISOString();
        pendingCompletedRef.current.set(itemId, completedAt);
        const next = markItemCompleted(itemsRef.current, itemId, completedAt);
        applyItemLedgerMutation({ kind: "complete", itemId, at: completedAt });
        askAfterComplete(itemId);
        void withMutation(
          next,
          async () => {
            const accessToken = await getFreshAccessToken();
            if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
            return completeFn({ data: { accessToken, plannedDayItemId: itemId } });
          },
          t("planner:timeline.toast.completeFailed"),
          () => {
            pendingCompletedRef.current.delete(itemId);
            applyItemLedgerMutation({ kind: "undo", itemId });
          },
        );
      },
      [askAfterComplete, completeFn, withMutation, t],
    );

    const handleAddConceptAt = useCallback(
      async (
        concept: BuilderConcept,
        segment: DaySegment | undefined,
        insertAt: number,
        beforeItemId?: string | null,
      ) => {
        const seg = segment ?? "morning";
        const tempId = `optimistic-${concept.conceptId}-${Date.now()}`;
        const optimistic: PlannerQueueItem = {
          id: tempId,
          conceptId: concept.conceptId,
          label: concept.label,
          symbol: concept.glyph,
          status: "later",
          position: insertAt,
          daySegment: seg,
          minDurationSeconds: concept.defaultMinDurationSeconds ?? 0,
          estimatedDurationMinutes: concept.defaultEstimatedDurationMinutes ?? undefined,
          source: "manual",
          isLocked: false,
          updatedAt: new Date().toISOString(),
        };
        const cur = itemsRef.current;
        const top = cur.filter((item) => !item.parentItemId);
        const safe = Math.max(0, Math.min(insertAt, top.length));
        // The server anchors on `beforeItemId`, so the preview does too.
        const anchored = beforeItemId ? cur.findIndex((item) => item.id === beforeItemId) : -1;
        const beforeTop = top[safe];
        const rawIndex =
          anchored >= 0
            ? anchored
            : beforeTop
              ? cur.findIndex((item) => item.id === beforeTop.id)
              : cur.length;
        const next = [...cur.slice(0, rawIndex), optimistic, ...cur.slice(rawIndex)].map(
          (it, idx) => ({
            ...it,
            position: idx,
          }),
        );
        const result = await withMutation(
          next,
          async () => {
            const accessToken = await getFreshAccessToken();
            if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
            return addFn({
              data: {
                accessToken,
                planDate,
                conceptKey: concept.conceptId,
                label: concept.label,
                symbol: concept.glyph,
                daySegment: seg,
                minDurationSeconds: concept.defaultMinDurationSeconds ?? 0,
                estimatedDurationMinutes: concept.defaultEstimatedDurationMinutes ?? null,
                insertAt: safe,
                ...(beforeItemId && !beforeItemId.startsWith("optimistic-") ? { beforeItemId } : {}),
              },
            });
          },
          t("planner:timeline.toast.couldNotAdd", { label: concept.label }),
        );
        return result !== null;
      },
      [addFn, withMutation, planDate, t],
    );

    const handleAddConcept = useCallback(
      (concept: BuilderConcept) => {
        void handleAddConceptAt(concept, undefined, topLevelCount(itemsRef.current));
      },
      [handleAddConceptAt],
    );

    /** Tap a saved routine in the toolbox → append it at the end of the day. */
    const handleAddSavedRoutine = useCallback(
      async (savedRoutineId: string) => {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        try {
          await instantiateFn({
            data: {
              accessToken,
              savedRoutineId,
              target: { kind: "plan", planDate, insertAt: topLevelCount(itemsRef.current) },
            },
          });
          await refresh();
          await refreshSavedRoutines();
        } catch (err) {
          toast.error(
            t("planner:timeline.toast.insertRoutineFailed", {
              detail: err instanceof Error ? err.message : String(err),
            }),
          );
        }
      },
      [instantiateFn, planDate, refresh, refreshSavedRoutines, t],
    );

    const handleDropConcept = useCallback(
      (
        payload: DropPayload,
        segment: DaySegment,
        _afterItemId: string | undefined,
        insertAt: number,
      ) => {
        void handleAddConceptAt(
          {
            conceptId: payload.conceptId,
            label: payload.label,
            glyph: payload.glyph,
            tags: [],
            defaultMinDurationSeconds: payload.defaultMinDurationSeconds ?? 0,
            defaultEstimatedDurationMinutes: payload.defaultEstimatedDurationMinutes ?? null,
          },
          segment,
          insertAt,
        );
      },
      [handleAddConceptAt],
    );

    // Deterministic-only empty-state action: resolves (weekday, dayType) and
    // applies the matching template via the backbone pipeline. No AI call.
    const handleApplyTemplate = useCallback(async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const tid = toast.loading(t("planner:horizon.toast.switchingDayType"));
      try {
        const result = (await ensureBackbone({ data: { accessToken, planDate } })) as {
          ok: boolean;
          appliedTemplateId: string | null;
        };
        if (!result.appliedTemplateId && dayClearedAt) {
          await setClearedAtFn({ data: { accessToken, planDate, clearedAt: null } });
          const retry = (await ensureBackbone({ data: { accessToken, planDate } })) as {
            ok: boolean;
            appliedTemplateId: string | null;
          };
          result.appliedTemplateId = retry.appliedTemplateId;
        }
        await refresh();
        if (result.appliedTemplateId) {
          toast.success(t("planner:horizon.toast.templateApplied"), { id: tid });
        } else {
          toast.success(t("planner:horizon.toast.dayTypeUpdatedNoTemplate"), { id: tid });
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("planner:horizon.toast.updateFailed"), {
          id: tid,
        });
      }
    }, [dayClearedAt, ensureBackbone, planDate, refresh, setClearedAtFn, t]);

    const handleFillGap = useCallback(
      async (fromTime: string, toTime: string, manualContext?: string) => {
        if (aiInFlightRef.current === "manual") {
          // Whole-day fill is running; targeted call cannot stack on top safely.
          toast.info(t("planner:timeline.toast.aiBusy"));
          return;
        }
        aiInFlightRef.current = "targeted";
        const accessToken = await getFreshAccessToken();
        if (!accessToken) {
          aiInFlightRef.current = null;
          return;
        }
        const tid = toast.loading(
          t("planner:timeline.toast.fillingGap", { from: fromTime, to: toTime }),
        );
        try {
          const result = (await fillGap({
            data: { accessToken, planDate, fromTime, toTime, manualContext },
          })) as {
            insertedCount: number;
            rejectedOutsideGapCount: number;
            rejectedUnknownConceptCount?: number;
            unknownConceptKeys?: string[];
          };
          await refresh();
          if (result.insertedCount === 0 && result.rejectedOutsideGapCount > 0) {
            toast.warning(
              t("planner:timeline.toast.gapFilledAllRejected", {
                rejected: result.rejectedOutsideGapCount,
              }),
              { id: tid },
            );
          } else {
            toast.success(
              t("planner:timeline.toast.gapFilledWithCounts", {
                inserted: result.insertedCount,
                rejected: result.rejectedOutsideGapCount,
              }),
              { id: tid },
            );
          }
          const unknown = result.rejectedUnknownConceptCount ?? 0;
          if (unknown > 0) {
            toast.warning(
              t("planner:timeline.toast.aiUnknownConcepts", {
                count: unknown,
                keys: (result.unknownConceptKeys ?? []).join(", "),
              }),
            );
          }
        } catch (err) {
          toast.dismiss(tid);
          if (!interceptSandboxBlocked(err)) {
            toast.error(
              err instanceof Error ? err.message : t("planner:timeline.toast.fillGapFailed"),
              { id: tid },
            );
          }
        } finally {
          aiInFlightRef.current = null;
        }
      },
      [fillGap, planDate, refresh, t],
    );

    const handleUndoComplete = useCallback(
      async (itemId: string) => {
        const prev = itemsRef.current;
        pendingRef.current = true;
        try {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
          await undoCompleteFn({ data: { accessToken, plannedDayItemId: itemId } });
          requestEnergyLedgerReload();
          await refresh();
        } catch (err) {
          setItems(prev);
          toast.error(err instanceof Error ? err.message : t("planner:timeline.toast.undoFailed"));
        } finally {
          window.setTimeout(() => {
            pendingRef.current = false;
          }, 400);
        }
      },
      [undoCompleteFn, refresh, t],
    );

    const completedItems = useMemo(() => items.filter((i) => i.status === "completed"), [items]);
    const activeItems = useMemo(() => items.filter((i) => i.status !== "completed"), [items]);
    // Live/today: feed the FULL items list (including completed) to the editor so
    // the Split-Today engine can pin past rows in Zone 1 and `isPast` graying +
    // JumpToNowChip resurrect naturally. Plan/future days stay on activeItems.
    const editorItems = mode === "live" && isToday ? items : activeItems;
    // Protocol view: the child's sentences hang under the row they are about.
    const showKidMessages = showKidMessagesOnTimeline(mode, isToday);
    const kidInbox = useKidMessages(showKidMessages ? (familyId ?? null) : null);
    const kidNight = useKidNightState();
    const nightSplit = useMemo(
      () => splitNightMessages(kidInbox.messages, kidNight.state),
      [kidInbox.messages, kidNight.state],
    );
    const kidMessagesByRow = useMemo(
      () =>
        attachKidMessages(
          editorItems.map((item) => ({
            id: item.id,
            label: item.label,
            startTime: item.startTime ?? null,
            vetoedAt: item.vetoedAt ?? null,
            completedAt: item.completedAt ?? null,
            parentItemId: item.parentItemId ?? null,
          })),

          /* A talker sentence was spoken WHILE its card was open, so it reads
             below that card. A veto/wish episode keeps its own placement. */
          nightSplit.day.map((msg) => ({
            ...msg,
            duringActivity: msg.spokenDuringActivity && !!msg.plannedDayItemId,
          })),
        ),
      [editorItems, nightSplit.day],
    );
    // The day's own notes (food, weight, medicine, documents) follow the same
    // rule as the sentences: anchored entries hang at their card, the rest
    // belongs to the day and is shown in the day boxes below the plan.
    const dayLog = useDayLog(mode === "live" && isToday ? planDate : null);
    const dayLogCounts = summarizeDayLogCounts(dayLog.chips);
    const dayLogStatus =
      dayLogCounts.food + dayLogCounts.health === 0
        ? t("live:dayLog.buttonEmpty")
        : [
            dayLogCounts.food ? t("live:dayLog.countFood", { count: dayLogCounts.food }) : null,
            dayLogCounts.health ? t("live:dayLog.countHealth", { count: dayLogCounts.health }) : null,
          ]
            .filter(Boolean)
            .join(" · ");
    /* Tapping a pill opens its detail drawer: correct the amount or the
     * wording, or remove the entry with a warning. */
    const [openLogChip, setOpenLogChip] = useState<DayLogChip | null>(null);
    const openDayLogChip = useCallback(
      (chip: DayLogChip) => {
        if (chip.source === "documents_registry") {
          dispatchOpenDocument(chip.id, planDate);
          return;
        }
        setOpenLogChip(chip);
      },
      [planDate],
    );
    const dayLogAttached = useMemo(
      () =>
        attachDayLogChips(
          editorItems.map((item) => ({ id: item.id, parentItemId: item.parentItemId ?? null })),
          dayLog.chips,
        ),
      [editorItems, dayLog.chips],
    );
    const autoLogAskByRow = useMemo(() => {
      void askTick; // recomputed on the ticker so a pulse ends on its own
      const newest = skippedAsks.length ? skippedAsks[skippedAsks.length - 1]! : null;
      const now = Date.now();
      const map = new Map<string, { kind: AutoLogKind; pulsing: boolean }>();
      /* EVERY activity that carries a question keeps its quiet place for the
         whole day — answered, skipped or never even seen. That place is how a
         parent adds or corrects later, so it must not depend on what happened
         in the drawer. */
      for (const item of editorItems) {
        const concept = concepts.find((c) => c.conceptId === item.conceptId);
        const prompt = resolveAutoLogPrompt({
          autologKind: concept?.autologKind ?? null,
          autologEnabled: concept?.autologEnabled,
        });
        if (prompt) map.set(item.id, { kind: prompt.kind, pulsing: false });
      }
      /* Only an OPEN question draws attention, and only the most recent one. */
      for (const entry of skippedAsks) {
        map.set(entry.itemId, {
          kind: entry.kind,
          pulsing: shouldPulseAutoLogChip({
            chipId: entry.itemId,
            newestChipId: newest?.itemId ?? null,
            ageMs: now - entry.at,
          }),
        });
      }
      return map;
    }, [askTick, concepts, editorItems, skippedAsks]);

    const editorDayClass: "today" | "future" = mode === "live" && isToday ? "today" : "future";

    const isEmpty = items.length === 0 && !bootstrapping && loadedOnce;
    const isInitialLoading = !loadedOnce && items.length === 0 && !bootstrapping;
    const onFillGap = useCallback(
      async (fromTime: string, toTime: string) => {
        await handleFillGap(fromTime, toTime);
      },
      [handleFillGap],
    );

    return (
      <div className="space-y-1">
        {bootstrapping ? (
          <p className="glass-slate rounded-lg px-3 py-2 text-center text-sm text-muted-foreground">
            {t("planner:timeline.drafting")}
          </p>
        ) : null}
        {isInitialLoading ? (
          <div
            aria-busy="true"
            aria-label={t("common:loading", { defaultValue: "Loading" })}
            className="space-y-2"
          >
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-3">
                <div className="w-14 space-y-1.5 pt-2">
                  <div className="h-3 w-10 animate-pulse rounded-md bg-muted/60" />
                </div>
                <div className="glass-slate flex-1 rounded-2xl p-3">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 animate-pulse rounded-xl bg-muted/60" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-2/5 animate-pulse rounded-md bg-muted/60" />
                      <div className="h-3 w-1/4 animate-pulse rounded-md bg-muted/60" />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}
        {isEmpty ? (
          <div className="rounded-2xl border border-bright/20 bg-bright/5 p-4 text-center text-sm text-muted-foreground shadow-sm">
            <p className="mb-1">{t("planner:timeline.noPlan", { date: formatPlanDateLabel(planDate, i18n.language) })}</p>
            <p className="mb-3">{t("planner:timeline.noPlanHint")}</p>
            <AsyncButton
              type="button"
              onClick={handleApplyTemplate}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-bright px-4 py-2 text-sm font-semibold text-bright-foreground shadow-sm transition-colors hover:bg-bright/90"
            >
              {t("planner:queue.applyTemplate")}
            </AsyncButton>
          </div>
        ) : null}
        {/* The editor (and with it the Toolbox) is ALWAYS mounted once the day
          has loaded — an empty day must stay buildable by hand, otherwise a
          tenant with empty templates has no way out. */}
        {isInitialLoading ? null : (
          <>
            {/* Phase: deduped — the only entry point to today's completed list
              is the dark "Heute erledigt" button in admin.live.tsx
              (CompletedTodayDrawer). The inline strip used to render here
              created a duplicate "Done" affordance on the same screen. */}
            {mode === "live" && isToday ? (
              <ParentTalkerAudio
                messages={kidInbox.messages}
                childName={kidInbox.childName}
                childPhotoUrl={kidInbox.childPhotoUrl}
                quietStartMinute={kidInbox.quietStartMinute}
                quietEndMinute={kidInbox.quietEndMinute}
              />
            ) : null}
            <SharedQueueEditor
              /* Plan days: the bear's notes sit right above the first activity. */
              beforeRowsSlot={
                autoUpdateTimelinePlacement(mode, isToday) === "plan" ? (
                  <>
                    <TemplateAutoUpdateBubble placement="plan" planDate={planDate} />
                    <TemplatePickBubble planDate={planDate} onChanged={() => refresh()} />
                  </>
                ) : undefined
              }
              afterFirstRowSlot={autoUpdateTimelinePlacement(mode, isToday) === "live" ? <><TemplateAutoUpdateBubble placement="live" planDate={planDate} />{planDate ? <DayAdjustEntry planDate={planDate} onChanged={() => refresh()} /> : null}</> : undefined}
              afterNowSlot={mode === "live" && isToday ? <StreakProtection onChanged={refresh} /> : undefined}
              items={editorItems}
              dayClass={editorDayClass}
              kidNightMessages={showKidMessages ? nightSplit.night : undefined}
              kidMessagesBefore={showKidMessages ? kidMessagesByRow.before : undefined}
              kidMessagesAfter={showKidMessages ? kidMessagesByRow.after : undefined}
              childName={kidInbox.childName}
              childPhotoUrl={kidInbox.childPhotoUrl}
              onDismissKidMessage={(id) => void kidInbox.dismiss(id)}
              onUndoKidMessageEnergy={(id) => void kidInbox.undoEnergy(id, planDate)}
              dayLogByRow={showKidMessages ? dayLogAttached.byRow : undefined}
              onOpenDayLogChip={openDayLogChip}
              autoLogAskByRow={mode === "live" ? autoLogAskByRow : undefined}
              onOpenAutoLog={
                mode === "live"
                  ? (itemId, _kind) => {
                      void openResolvedAutoLog(itemId);
                    }
                  : undefined
              }
              onAddDayLog={
                mode === "live"
                  ? (itemId) => {
                      void openResolvedAutoLog(itemId);
                    }
                  : undefined
              }
              mode={mode === "plan" ? "draft" : "live"}
              energyPlanDate={planDate}
              energyAnchor={energyAnchor}
              onUndoEnergyAnchor={() => void undoEnergyAnchor()}
              renderLiveCommandBar={renderLiveCommandBar}
              nowFocusRequestKey={nowFocusRequestKey}
              theme={theme}
              concepts={concepts}
              availableTags={availableTags}
              savedRoutines={savedRoutines}
              onDeleteSavedRoutine={(id) => void removeSavedRoutine(id)}
              onSavedRoutineChanged={async () => {
                await Promise.all([refresh(), refreshSavedRoutines()]);
              }}
              onDropSavedRoutine={async (savedRoutineId, _segment, _afterId, insertAt) => {
                const accessToken = await getFreshAccessToken();
                if (!accessToken) return;
                try {
                  await instantiateFn({
                    data: {
                      accessToken,
                      savedRoutineId,
                      target: { kind: "plan", planDate, insertAt },
                    },
                  });
                  await refresh();
                  await refreshSavedRoutines();
                } catch (err) {
                  toast.error(
                    t("planner:timeline.toast.insertRoutineFailed", {
                      detail: err instanceof Error ? err.message : String(err),
                    }),
                  );
                }
              }}
              onReorder={handleReorder}
              onPatch={handlePatch}
              onRemove={handleRemove}
              onClearVeto={mode === "live" ? handleClearVeto : undefined}
              onUndoComplete={mode === "live" && isToday ? handleUndoComplete : undefined}
              onToggleLock={mode === "live" ? handleToggleLock : undefined}
              onComplete={mode === "live" ? handleComplete : undefined}
              onCompleteRoutine={
                mode === "live"
                  ? (parentId: string) => {
                      const cur = itemsRef.current;
                      const completedAt = new Date().toISOString();
                      const routine = markRoutineCompleted(cur, parentId, completedAt);
                      for (const id of routine.completedIds) {
                        pendingCompletedRef.current.set(id, completedAt);
                      }
                      applyItemLedgerMutation({
                        kind: "complete",
                        itemId: parentId,
                        at: completedAt,
                      });
                      askAfterComplete(parentId);
                      void withMutation(
                        routine.items,
                        async () => {
                          const accessToken = await getFreshAccessToken();
                          if (!accessToken)
                            throw new Error(t("planner:timeline.toast.notSignedIn"));
                          return completeRoutineFn({
                            data: { accessToken, plannedDayItemId: parentId },
                          });
                        },
                        t("planner:timeline.toast.completeFailed"),
                        () => {
                          for (const id of routine.completedIds)
                            pendingCompletedRef.current.delete(id);
                          applyItemLedgerMutation({ kind: "undo", itemId: parentId });
                        },
                      );
                    }
                  : undefined
              }
              onAddConcept={handleAddConcept}
              onInsertConcept={(concept, target) =>
                handleAddConceptAt(
                  concept,
                  undefined,
                  resolveLiveInsertIndex(itemsRef.current, target),
                  target.beforeItemId,
                )
              }
              onInsertSavedRoutine={async (savedRoutineId, target) => {
                const accessToken = await getFreshAccessToken();
                if (!accessToken) return false;
                try {
                  await instantiateFn({
                    data: {
                      accessToken,
                      savedRoutineId,
                      target: {
                        kind: "plan",
                        planDate,
                        insertAt: resolveLiveInsertIndex(itemsRef.current, target),
                        ...(target.beforeItemId && !target.beforeItemId.startsWith("optimistic-")
                          ? { beforeItemId: target.beforeItemId }
                          : {}),
                      },
                    },
                  });
                  await refresh();
                  await refreshSavedRoutines();
                  return true;
                } catch (err) {
                  toast.error(
                    t("planner:timeline.toast.insertRoutineFailed", {
                      detail: err instanceof Error ? err.message : String(err),
                    }),
                  );
                  return false;
                }
              }}
              onAddSavedRoutine={handleAddSavedRoutine}
              onDropConcept={handleDropConcept}
              onFillGap={onFillGap}
              hideEmptyPastSegments={mode === "live"}
              onConvertToRoutine={async (id, color) => {
                const accessToken = await getFreshAccessToken();
                if (!accessToken) return;
                try {
                  await convertRoutineFn({
                    data: { accessToken, plannedDayItemId: id, routineColor: color },
                  });
                  await refresh();
                } catch (err) {
                  toast.error(
                    err instanceof Error ? err.message : t("planner:timeline.toast.convertFailed"),
                  );
                }
              }}
              onAddChild={(parentId, concept) => {
                const tempId = `optimistic-${concept.conceptId}-${Date.now()}`;
                const cur = itemsRef.current;
                const childrenOfParent = cur.filter((i) => i.parentItemId === parentId);
                const optimistic: PlannerQueueItem = {
                  id: tempId,
                  conceptId: concept.conceptId,
                  label: concept.label,
                  symbol: concept.glyph,
                  status: "later",
                  position: childrenOfParent.length,
                  daySegment: "morning",
                  minDurationSeconds: concept.defaultMinDurationSeconds ?? 0,
                  estimatedDurationMinutes: concept.defaultEstimatedDurationMinutes ?? undefined,
                  source: "manual",
                  isLocked: false,
                  parentItemId: parentId,
                  updatedAt: new Date().toISOString(),
                };
                void withMutation(
                  [...cur, optimistic],
                  async () => {
                    const accessToken = await getFreshAccessToken();
                    if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
                    return addFn({
                      data: {
                        accessToken,
                        planDate,
                        conceptKey: concept.conceptId,
                        label: concept.label,
                        symbol: concept.glyph,
                        daySegment: "morning",
                        minDurationSeconds: concept.defaultMinDurationSeconds ?? 0,
                        estimatedDurationMinutes: concept.defaultEstimatedDurationMinutes ?? null,
                        parentItemId: parentId,
                        insertAt: childrenOfParent.length,
                      },
                    });
                  },
                  t("planner:timeline.toast.couldNotAdd", { label: concept.label }),
                );
              }}
              onSaveAsToolboxRoutine={async (itemId) => {
                const accessToken = await getFreshAccessToken();
                if (!accessToken) return;
                try {
                  await saveAsRoutineFn({ data: { accessToken, plannedDayItemId: itemId } });
                  await refreshSavedRoutines();
                  toast.success(t("planner:timeline.toast.savedToToolbox"));
                } catch (err) {
                  toast.error(
                    t("planner:timeline.toast.saveFailed", {
                      detail: err instanceof Error ? err.message : String(err),
                    }),
                  );
                }
              }}
            />
            {/* The day's own summary — food and health of the whole day, plus
              the one button that logs something without an activity. */}
            {mode === "live" && isToday ? (
              <div className="mx-auto w-full md:max-w-4xl">
                <BrainPlusButton dayKey={planDate} />
                <LiveSectionMarker direction="end" />
              </div>
            ) : null}
          </>
        )}
        <DayLogDetailDrawer
          chip={openLogChip}
          onOpenChange={(open) => {
            if (!open) setOpenLogChip(null);
          }}
        />
        {autoLogAsk ? (
          <AutoLogDrawer
            open
            kind={autoLogAsk.kind}
            plannedDayItemId={autoLogAsk.itemId}
            activityLabel={autoLogAsk.label}
            /* A bedtime card carried into the morning files its note on that evening. */
            dayKey={noteDayKeyFor(
              {
                carried_from_night: Boolean(
                  itemsRef.current.find((i) => i.id === autoLogAsk.itemId)?.noteDayKey,
                ),
                carried_from_date: itemsRef.current.find((i) => i.id === autoLogAsk.itemId)?.noteDayKey,
              },
              planDate,
            )}
            /* Parent view: off unless the family chose "on by default". */
            voiceDefault={autoLogAsk.voice}
            idleCloseSeconds={autoLogAsk.idleCloseSeconds}
            onSpeakOption={(option, state) => {
              const kind =
                autoLogAsk.kind === "medication"
                  ? state === "on"
                    ? "tookMedicine"
                    : "notTookMedicine"
                  : (option as { isDrink?: boolean }).isDrink
                    ? state === "on"
                      ? "drank"
                      : "notDrank"
                    : state === "on"
                      ? "ate"
                      : "notAte";
              // Spoken only — the pill under the card is the record, so the
              // answer never shows up a second time as a chat sentence.
              return voice.speakChildIntent(kind, option.label, false);
            }}
            onAnswered={() => {
              askAnsweredRef.current = true;
              // Answered — the quiet place under the card is no longer needed.
              const answeredItemId = autoLogAsk.itemId;
              if (answeredItemId) {
                setSkippedAsks((prev) => prev.filter((entry) => entry.itemId !== answeredItemId));
              }
            }}
            onOpenChange={(open) => {
              if (open) return;
              const asked = autoLogAsk;
              const askedItemId = asked.itemId;
              setAutoLogAsk(null);
              // Nothing answered? The question leaves a quiet chip, not a nag.
              const askedKind = asked.kind;
              if (!askAnsweredRef.current && askedItemId && askedKind) {
                setSkippedAsks((prev) => [
                  ...prev.filter((entry) => entry.itemId !== askedItemId),
                  { itemId: askedItemId, kind: askedKind, at: Date.now() },
                ]);
              }
            }}
          />
        ) : null}
        {/* Domain A — static control BOX at the end of the scroll list. NOT
          sticky, NOT floating: the user scrolls to find it. `mb-24` keeps it
          clear of the bottom-right Chat FAB on mobile. One glass surface,
          one function per row, left-aligned, hairline separators. */}
        <div data-timeline-end="true" className="mx-auto mt-3 mb-24 flex w-full flex-col items-center gap-3 md:max-w-4xl">
          {beforeControlBox ? <div className="w-full space-y-3">{beforeControlBox}</div> : null}
          <LiveSectionGrid>
          {mode === "live" && isToday ? (
            <LiveSectionButton
              icon={<Brain />}
              title={t("live:dayLog.buttonTitle")}
              status={dayLogStatus}
            >
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() =>
                    setAutoLogAsk({ itemId: null, kind: null, label: "", voice: false, idleCloseSeconds: 0 })
                  }
                  className="glass-slate focus-ring flex min-h-11 w-full items-center gap-3 rounded-3xl px-4 py-3 text-left text-base font-semibold text-slate-900"
                >
                  <Plus className="h-5 w-5 text-sky-600" aria-hidden />
                  {t("live:dayLog.addEntry")}
                </button>
                <DayLogBoxes chips={dayLog.chips} onOpen={openDayLogChip} surface="light" />
              </div>
            </LiveSectionButton>
          ) : null}
          {afterControlButton}
          {mode === "live" && isToday ? <KidViewControlButton /> : null}
          {mode === "live" ? null : (
          <LiveSectionButton
            icon={<SlidersHorizontal />}
            title={t("planner:timeline.clearDay.button")}
            status={t("planner:timeline.controlBox.status")}
          >
          <div className="glass-slate w-full overflow-hidden rounded-3xl px-4 py-2">
            <LiveControlList>
              <LiveControlRow
                destructive
                className="lg:col-span-2 lg:border-r-0 lg:pr-1"
                icon={<Trash2 className="h-5 w-5" />}
                title={t("planner:timeline.clearDay.button")}
                onClick={() => setClearOpen(true)}
              />
            </LiveControlList>
          </div>
          </LiveSectionButton>
          )}
          </LiveSectionGrid>
            <AlertDialog open={clearOpen} onOpenChange={setClearOpen}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("planner:timeline.clearDay.confirmTitle")}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {familyId === DEMO_MASTER_FAMILY_ID
                      ? t("planner:timeline.clearDay.confirmDescriptionPurge")
                      : t("planner:timeline.clearDay.confirmDescription")}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("planner:timeline.clearDay.cancel")}</AlertDialogCancel>
                  <AsyncButton
                    variant="destructive"
                    loadingText={t("planner:timeline.clearDay.clearing")}
                    onClick={async () => {
                      const accessToken = await getFreshAccessToken();
                      if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
                      bootstrappedRef.current = true;
                      const res = (await clearDayFn({ data: { accessToken, planDate } })) as {
                        deletedCount: number;
                      };
                      console.info("[ClearDay] wipe complete", {
                        planDate,
                        deletedCount: res.deletedCount,
                      });
                      toast.success(
                        t("planner:timeline.clearDay.success", { count: res.deletedCount }),
                      );
                      setDayClearedAt(new Date().toISOString());
                      await refresh();
                      setClearOpen(false);
                    }}
                    errorToast={(err) =>
                      `${t("planner:timeline.clearDay.failed")}: ${err instanceof Error ? err.message : String(err)}`
                    }
                  >
                    {t("planner:timeline.clearDay.confirmCta")}
                  </AsyncButton>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
        </div>
      </div>
    );
  },
);

/** "Samstag, 21. November" instead of the raw ISO key in the empty-day hint. */
function formatPlanDateLabel(planDate: string, language: string): string {
  const d = new Date(`${planDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return planDate;
  return d.toLocaleDateString(language?.startsWith("en") ? "en-GB" : "de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}
