/**
 * Phase 7 — UnifiedDayTimeline
 * Single Apple-style timeline used by both the white "Plan" view
 * (/admin/queue) and the blue "Live" view (/admin/live).
 *
 * Reads from `planned_day_items` for the given planDate, mutates via the
 * Phase 7 planner mutation server fns, and subscribes to Supabase realtime
 * for instant cross-tab + cross-page sync (Plan ↔ Live).
 *
 * AI items render with a 🐻 next to the label. Touching an AI item flips
 * its source to "manual" + locks it server-side, so the next regenerate
 * never overwrites it (the bear emoji disappears automatically because
 * realtime echoes the new source back).
 */
import { useServerFn } from "@tanstack/react-start";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { SharedQueueEditor, type DropPayload } from "@/components/admin/SharedQueueEditor";
import type { BuilderConcept } from "@/components/admin/BuilderBar";
import type { AvailableTag } from "@/components/admin/TagFilterBar";
import { supabase } from "@/integrations/supabase/client";
import type { PlannerQueueItem } from "@/types/elija";
import { normalizeDaySegment, type DaySegment } from "@/lib/planner/daySegments";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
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
import { aiFillGapsFn, clearPlannedDayFn, ensureBackboneBeforeAiFn, setPlannedDayClearedAtFn } from "@/server/dayPlanCore.functions";
import { getElijaTodayIso } from "@/lib/planner/today";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { AsyncButton } from "@/components/ui/async-button";
import { Trash2 } from "lucide-react";
import { completeRoutineParentFn, convertItemToRoutineFn, instantiateSavedRoutineFn, saveItemAsRoutineFn } from "@/server/plannerSync.functions";
import { useSavedRoutines } from "@/lib/admin/useSavedRoutines";

type PlannedDayItemMetadata = {
  symbol?: string;
  interest_bridge_for?: string;
  interest_tag?: string;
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
  routine_color?: string | null;
  source: "ai" | "template" | "manual" | "calendar";
  is_locked: boolean;
  ai_rationale?: string | null;
  completed_at?: string | null;
  metadata?: PlannedDayItemMetadata | null;
  /** Flat color attached server-side by `attachConceptColors` — see
   *  plannerSync.server.ts (planned_day_items has no FK to activity_concepts,
   *  so the PostgREST embed was replaced by a two-step batch fetch). */
  conceptColor?: string | null;
};

type PlannedDayPayload = {
  day: { id: string; plan_date: string; status: string; is_locked: boolean; cleared_at?: string | null } | null;
  items: PlannedDayItemRow[];
} | null;

const ALLOWED_CONCEPT_COLORS = ["blue", "pink", "mint", "peach", "lavender"] as const;

function rowToQueueItem(row: PlannedDayItemRow, idx: number): PlannerQueueItem {
  const meta = row.metadata ?? null;
  const rawColor = row.conceptColor;
  const conceptColor =
    typeof rawColor === "string" &&
    (ALLOWED_CONCEPT_COLORS as readonly string[]).includes(rawColor)
      ? rawColor
      : null;
  return {
    id: row.id,
    plannedDayItemId: row.id,
    conceptId: row.concept_key ?? row.activity_concept_id ?? row.id,
    label: row.label,
    symbol: row.symbol ?? meta?.symbol ?? "□",
    status: row.completed_at ? "completed" : idx === 0 ? "active" : idx === 1 ? "next" : "later",
    position: idx,
    daySegment: normalizeDaySegment(row.day_segment),
    startTime: row.start_time ? row.start_time.slice(0, 5) : undefined,
    endTime: row.end_time ? row.end_time.slice(0, 5) : undefined,
    minDurationSeconds: row.min_duration_seconds ?? 0,
    estimatedDurationMinutes: row.estimated_duration_minutes ?? undefined,
    startTimeIsFixed: !!row.start_time_is_fixed,
    parentItemId: row.parent_item_id ?? null,
    isRoutine: !!row.is_routine,
    routineColor: row.routine_color ?? null,
    conceptColor,
    isLocked: !!row.is_locked,
    source: row.source,
    aiRationale: row.ai_rationale ?? undefined,
    interestBridgeFor: meta?.interest_bridge_for ?? null,
    interestTag: meta?.interest_tag ?? null,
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
};

/** Imperative handle so parent routes can `await ref.current?.refresh()`
 *  after a template apply / template merge to guarantee the UI shows the
 *  new items BEFORE any modal/drawer auto-closes. */
export type UnifiedDayTimelineHandle = {
  refresh: () => Promise<void>;
};

export const UnifiedDayTimeline = forwardRef<UnifiedDayTimelineHandle, UnifiedDayTimelineProps>(function UnifiedDayTimeline(
  {
    planDate,
    theme = "default",
    mode = "live",
    concepts,
    availableTags,
    autoBootstrap = false,
    familyId,
  },
  ref,
) {
  const { t } = useTranslation(["planner", "common"]);
  const loadDay = useServerFn(getPlannedDayFn);
  const patchFn = useServerFn(patchPlannedItemFn);
  const completeFn = useServerFn(completePlannedItemFn);
  const undoCompleteFn = useServerFn(undoCompletePlannedItemFn);
  const reorderFn = useServerFn(reorderPlannedDayFn);
  const addFn = useServerFn(addPlannedItemFn);
  const removeFn = useServerFn(removePlannedItemFn);
  const lockFn = useServerFn(togglePlannedItemLockFn);
  const ensureBackbone = useServerFn(ensureBackboneBeforeAiFn);
  const fillGap = useServerFn(aiFillGapsFn);
  const clearDayFn = useServerFn(clearPlannedDayFn);
  const setClearedAtFn = useServerFn(setPlannedDayClearedAtFn);
  const [clearOpen, setClearOpen] = useState(false);
  const [dayClearedAt, setDayClearedAt] = useState<string | null>(null);
  const [tiktokBusy, setTiktokBusy] = useState(false);
  const todayIso = useMemo(() => getElijaTodayIso(), []);
  const isToday = planDate === todayIso;
  const convertRoutineFn = useServerFn(convertItemToRoutineFn);
  const instantiateFn = useServerFn(instantiateSavedRoutineFn);
  const saveAsRoutineFn = useServerFn(saveItemAsRoutineFn);
  const completeRoutineFn = useServerFn(completeRoutineParentFn);
  const { routines: savedRoutines, refresh: refreshSavedRoutines, remove: removeSavedRoutine } = useSavedRoutines();

  const [items, setItems] = useState<PlannerQueueItem[]>([]);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  const pendingRef = useRef(false);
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
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      const result = (await loadDay({ data: { accessToken, planDate } })) as PlannedDayPayload;
      const rows = (result?.items ?? []) as PlannedDayItemRow[];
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
      if (!pendingRef.current) setItems(mapped);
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
  }, [loadDay, planDate, autoBootstrap, ensureBackbone, fillGap, isToday]);

  // Expose refresh() to parents (e.g. apply-template flow awaits this so the
  // drawer only closes once the timeline shows the new rows).
  useImperativeHandle(ref, () => ({ refresh }), [refresh]);

  useEffect(() => {
    bootstrappedRef.current = false;
    void refresh();
  }, [refresh, planDate]);

  // Realtime: any change to planned_day_items for this family triggers a refetch.
  // Cheap and correct — server is canonical, no risk of clobbering optimistic edits.
  useEffect(() => {
    if (!familyId) return;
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
          // Skip if a local mutation is in-flight; it'll resync when it lands.
          if (pendingRef.current) return;
          void refresh();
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
          if (pendingRef.current) return;
          void refresh();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [familyId, planDate, refresh]);

  const withMutation = useCallback(
    async <T,>(optimistic: PlannerQueueItem[], run: () => Promise<T>, errLabel: string) => {
      const prev = itemsRef.current;
      pendingRef.current = true;
      setItems(optimistic);
      try {
        const r = await run();
        await refresh();
        return r;
      } catch (err) {
        setItems(prev);
        const detail = err instanceof Error ? err.message : String(err);
        toast.error(`${errLabel}: ${detail}`);
        return null;
      } finally {
        window.setTimeout(() => {
          pendingRef.current = false;
        }, 400);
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
    [reorderFn, patchFn, withMutation, planDate, t],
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
        "startTimeIsFixed" in patch
          ? !!patch.startTimeIsFixed
          : !!existing?.startTimeIsFixed;
      const safeStartTime = willBeFixed
        ? patch.startTime ?? null
        : null;
      const safeEndTime = willBeFixed
        ? patch.endTime ?? null
        : null;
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
          window.setTimeout(() => {
            pendingRef.current = false;
          }, isRoutineChild ? 1500 : 400);
        }
      })();
    },
    [removeFn, refresh, t],
  );

  const handleToggleLock = useCallback(
    (itemId: string, nextLocked: boolean) => {
      const next = itemsRef.current.map((i) =>
        i.id === itemId
          ? { ...i, isLocked: nextLocked, source: nextLocked && i.source === "ai" ? "manual" as const : i.source }
          : i,
      );
      void withMutation(
        next,
        async () => {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
          return lockFn({ data: { accessToken, plannedDayItemId: itemId, isLocked: nextLocked } });
        },
        t("planner:timeline.toast.lockToggleFailed"),
      );
    },
    [lockFn, withMutation, t],
  );

  const handleComplete = useCallback(
    (itemId: string) => {
      const next = itemsRef.current
        .map((i) => (i.id === itemId ? { ...i, status: "completed" as const } : i))
        .filter((i) => i.id !== itemId || i.status !== "completed");
      void withMutation(
        next,
        async () => {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
          return completeFn({ data: { accessToken, plannedDayItemId: itemId } });
        },
        t("planner:timeline.toast.completeFailed"),
      );
    },
    [completeFn, withMutation, t],
  );

  const handleAddConceptAt = useCallback(
    (concept: BuilderConcept, segment: DaySegment | undefined, insertAt: number) => {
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
      const safe = Math.max(0, Math.min(insertAt, cur.length));
      const next = [...cur.slice(0, safe), optimistic, ...cur.slice(safe)].map((it, idx) => ({
        ...it,
        position: idx,
      }));
      void withMutation(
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
            },
          });
        },
        t("planner:timeline.toast.couldNotAdd", { label: concept.label }),
      );
    },
    [addFn, withMutation, planDate, t],
  );

  const handleAddConcept = useCallback(
    (concept: BuilderConcept) => {
      handleAddConceptAt(concept, undefined, itemsRef.current.length);
    },
    [handleAddConceptAt],
  );

  const handleDropConcept = useCallback(
    (
      payload: DropPayload,
      segment: DaySegment,
      _afterItemId: string | undefined,
      insertAt: number,
    ) => {
      handleAddConceptAt(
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
      toast.error(
        err instanceof Error ? err.message : t("planner:horizon.toast.updateFailed"),
        { id: tid },
      );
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
      const tid = toast.loading(t("planner:timeline.toast.fillingGap", { from: fromTime, to: toTime }));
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
        toast.error(err instanceof Error ? err.message : t("planner:timeline.toast.fillGapFailed"), { id: tid });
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

  const completedItems = useMemo(
    () => items.filter((i) => i.status === "completed"),
    [items],
  );
  const activeItems = useMemo(
    () => items.filter((i) => i.status !== "completed"),
    [items],
  );
  // Live/today: feed the FULL items list (including completed) to the editor so
  // the Split-Today engine can pin past rows in Zone 1 and `isPast` graying +
  // JumpToNowChip resurrect naturally. Plan/future days stay on activeItems.
  const editorItems = mode === "live" && isToday ? items : activeItems;
  const editorDayClass: "today" | "future" =
    mode === "live" && isToday ? "today" : "future";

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
        <p className="rounded-lg bg-muted/40 px-3 py-2 text-center text-xs text-muted-foreground">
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
                <div className="h-3 w-10 animate-pulse rounded-md bg-muted/60 dark:bg-white/[0.06]" />
              </div>
              <div className="flex-1 rounded-2xl border border-border/60 bg-card/60 p-3">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 animate-pulse rounded-xl bg-muted/60 dark:bg-white/[0.06]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-2/5 animate-pulse rounded-md bg-muted/60 dark:bg-white/[0.06]" />
                    <div className="h-3 w-1/4 animate-pulse rounded-md bg-muted/60 dark:bg-white/[0.06]" />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {isEmpty ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          <p className="mb-3">{t("planner:timeline.noPlan", { date: planDate })}</p>
          <AsyncButton
            type="button"
            onClick={handleApplyTemplate}
            className="inline-flex items-center justify-center rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {t("planner:queue.applyTemplate")}
          </AsyncButton>
        </div>
      ) : (
        <>
          {/* Phase: deduped — the only entry point to today's completed list
              is the dark "Heute erledigt" button in admin.live.tsx
              (CompletedTodayDrawer). The inline strip used to render here
              created a duplicate "Done" affordance on the same screen. */}
          <SharedQueueEditor
            items={editorItems}
            dayClass={editorDayClass}
            mode={mode === "plan" ? "draft" : "live"}
            theme={theme}
            concepts={concepts}
            availableTags={availableTags}
            savedRoutines={savedRoutines}
            onDeleteSavedRoutine={(id) => void removeSavedRoutine(id)}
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
                toast.error(t("planner:timeline.toast.insertRoutineFailed", { detail: err instanceof Error ? err.message : String(err) }));
              }
            }}
            onReorder={handleReorder}
            onPatch={handlePatch}
            onRemove={handleRemove}
            onToggleLock={mode === "live" ? handleToggleLock : undefined}
            onComplete={mode === "live" ? handleComplete : undefined}
            onCompleteRoutine={
              mode === "live"
                ? (parentId: string) => {
                    const cur = itemsRef.current;
                    const optimistic = cur.map((it) =>
                      it.id === parentId || it.parentItemId === parentId
                        ? { ...it, status: "completed" as const }
                        : it,
                    );
                    void withMutation(
                      optimistic,
                      async () => {
                        const accessToken = await getFreshAccessToken();
                        if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
                        return completeRoutineFn({
                          data: { accessToken, plannedDayItemId: parentId },
                        });
                      },
                      t("planner:timeline.toast.completeFailed"),
                    );
                  }
                : undefined
            }
            onAddConcept={handleAddConcept}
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
                toast.error(err instanceof Error ? err.message : t("planner:timeline.toast.convertFailed"));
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
                toast.error(t("planner:timeline.toast.saveFailed", { detail: err instanceof Error ? err.message : String(err) }));
              }
            }}
          />
        </>
      )}
      {/* Domain A — static "Pill" at the end of the scroll list. NOT sticky,
          NOT floating: the user scrolls to find it. `mb-24` keeps it clear of
          the bottom-right Chat FAB on mobile. Left = solid red destructive
          Clear-Day. Right (Live + today only) = TikTok-Modus switch. */}
      <div data-timeline-end="true" className="mt-2 mb-3 flex w-full justify-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-card/70 px-2 py-1 shadow-sm backdrop-blur">
          <AlertDialog open={clearOpen} onOpenChange={setClearOpen}>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-full bg-destructive/90 px-2.5 py-1 text-[11px] font-semibold text-destructive-foreground hover:bg-destructive"
              >
                <Trash2 className="h-3 w-3" />
                {t("planner:timeline.clearDay.button")}
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("planner:timeline.clearDay.confirmTitle")}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t("planner:timeline.clearDay.confirmDescription")}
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
          {mode === "live" && isToday ? (
            <label className="flex items-center gap-1.5 pl-1 pr-2 text-[11px] text-muted-foreground">
              <Switch
                checked={dayClearedAt == null}
                disabled={tiktokBusy}
                onCheckedChange={async (next) => {
                  if (tiktokBusy) return;
                  if (typeof navigator !== "undefined" && navigator.onLine === false) {
                    // Domain A: offline → optimistic UI + queued toast wording.
                    toast.info(t("planner:timeline.tiktok.offlineQueued"));
                    setDayClearedAt(next ? null : new Date().toISOString());
                    return;
                  }
                  setTiktokBusy(true);
                  const prev = dayClearedAt;
                  const optimistic = next ? null : new Date().toISOString();
                  setDayClearedAt(optimistic);
                  try {
                    const accessToken = await getFreshAccessToken();
                    if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
                    await setClearedAtFn({
                      data: { accessToken, planDate, clearedAt: optimistic },
                    });
                    if (next) {
                      bootstrappedRef.current = false;
                      toast.success(t("planner:timeline.tiktok.resumedToast"));
                      await refresh();
                    } else {
                      bootstrappedRef.current = true;
                      toast.success(t("planner:timeline.tiktok.pausedToast"));
                    }
                  } catch (err) {
                    setDayClearedAt(prev);
                    toast.error(
                      err instanceof Error ? err.message : t("planner:timeline.tiktok.failed"),
                    );
                  } finally {
                    setTiktokBusy(false);
                  }
                }}
                aria-label={t("planner:timeline.tiktok.label")}
              />
              <span className="font-medium text-foreground">{t("planner:timeline.tiktok.label")}</span>
            </label>
          ) : null}
        </div>
      </div>

    </div>
  );
});

