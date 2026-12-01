/**
 * Phase 4 — Template Timeline Editor.
 * Re-uses SharedQueueEditor against template-scoped server fns (planned_day_items
 * with template_id). No live mirroring, no completion flow.
 */
import { requestContentTranslation } from "@/lib/i18n/requestTranslation";
import { readRoutineOrigin } from "@elija-os/core/planner/routineOrigin";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

import { SharedQueueEditor, type DropPayload } from "@/components/admin/SharedQueueEditor";
import type { BuilderConcept } from "@/components/admin/BuilderBar";
import type { AvailableTag } from "@/components/admin/TagFilterBar";
import type { PlannerQueueItem } from "@/types/elija";
import { normalizeDaySegment, type DaySegment } from "@/lib/planner/daySegments";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { useSavedRoutines } from "@/lib/admin/useSavedRoutines";
import {
  addDayTemplateItemFn,
  convertItemToRoutineFn,
  getDayTemplateItemsFn,
  instantiateSavedRoutineFn,
  patchPlannedItemFn,
  removePlannedItemFn,
  reorderDayTemplateFn,
  saveItemAsRoutineFn,
} from "@/server/plannerSync.functions";

type Row = {
  id: string;
  position: number;
  day_segment: string;
  start_time: string | null;
  end_time: string | null;
  concept_key?: string | null;
  activity_concept_id?: string | null;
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
  metadata?: Record<string, unknown> | null;
};

function rowToItem(row: Row, idx: number): PlannerQueueItem {
  return {
    id: row.id,
    plannedDayItemId: row.id,
    conceptId: row.concept_key ?? row.activity_concept_id ?? row.id,
    label: row.label,
    symbol: row.symbol ?? "□",
    status: idx === 0 ? "active" : "later",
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
    isLocked: !!row.is_locked,
    source: row.source,
    updatedAt: new Date().toISOString(),
  };
}

export function TemplateTimelineEditor({
  templateId,
  concepts,
  availableTags,
}: {
  templateId: string;
  concepts: BuilderConcept[];
  availableTags: AvailableTag[];
}) {
  const { t } = useTranslation(["planner"]);
  const loadFn = useServerFn(getDayTemplateItemsFn);
  const addFn = useServerFn(addDayTemplateItemFn);
  const reorderFn = useServerFn(reorderDayTemplateFn);
  const patchFn = useServerFn(patchPlannedItemFn);
  const removeFn = useServerFn(removePlannedItemFn);
  const convertFn = useServerFn(convertItemToRoutineFn);
  const instantiateFn = useServerFn(instantiateSavedRoutineFn);
  const saveAsRoutineFn = useServerFn(saveItemAsRoutineFn);
  const {
    routines: savedRoutines,
    refresh: refreshSavedRoutines,
    remove: removeSavedRoutine,
  } = useSavedRoutines();

  const [items, setItems] = useState<PlannerQueueItem[]>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const refresh = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const result = (await loadFn({ data: { accessToken, templateId } })) as { items: Row[] } | null;
    const rows = result?.items ?? [];
    setItems(
      rows
        .slice()
        .sort((a, b) => a.position - b.position)
        .map(rowToItem),
    );
  }, [loadFn, templateId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const wrap = async (run: () => Promise<unknown>, label: string) => {
    try {
      await run();
      await refresh();
    } catch (err) {
      toast.error(`${label}: ${err instanceof Error ? err.message : String(err)}`);
      // Phase 2 Bug 1 — rethrow so the drawer await chain can keep the
      // drawer open on failure instead of closing on a swallowed rejection.
      throw err;
    }
  };

  const handleAdd = (concept: BuilderConcept, segment: DaySegment | undefined, insertAt: number) =>
    void wrap(
      async () => {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error(t("planner:queueEditor.notSignedIn"));
        return addFn({
          data: {
            accessToken,
            templateId,
            conceptKey: concept.conceptId,
            label: concept.label,
            symbol: concept.glyph,
            daySegment: segment ?? "morning",
            minDurationSeconds: concept.defaultMinDurationSeconds ?? 0,
            estimatedDurationMinutes: concept.defaultEstimatedDurationMinutes ?? null,
            insertAt,
          },
        });
      },
      t("planner:queueEditor.couldNotAdd", { label: concept.label }),
    );

  return (
    <SharedQueueEditor
      items={items}
      mode="draft"
      concepts={concepts}
      availableTags={availableTags}
      savedRoutines={savedRoutines}
      onDeleteSavedRoutine={(id) => void removeSavedRoutine(id)}
      onSavedRoutineChanged={async () => {
        await Promise.all([refresh(), refreshSavedRoutines()]);
      }}
      onDropSavedRoutine={(savedRoutineId, _segment, _afterId, insertAt) =>
        void wrap(async () => {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) throw new Error(t("planner:queueEditor.notSignedIn"));
          await instantiateFn({
            data: {
              accessToken,
              savedRoutineId,
              target: { kind: "template", templateId, insertAt },
            },
          });
          await refreshSavedRoutines();
        }, t("planner:queueEditor.couldNotInsertRoutine"))
      }
      onReorder={(next) =>
        void wrap(async () => {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) throw new Error(t("planner:queueEditor.notSignedIn"));
          return reorderFn({
            data: {
              accessToken,
              templateId,
              orderedItemIds: next.map((n) => n.id),
            },
          });
        }, t("planner:queueEditor.reorderFailed"))
      }
      onPatch={(itemId, patch) =>
        void wrap(async () => {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) throw new Error(t("planner:queueEditor.notSignedIn"));
          // v4 Dynamic Queue — strip startTime/endTime when the row is (or
          // will be) flexible, so the DB CHECK never has to reject the patch.
          const existing = items.find((i) => i.id === itemId);
          const willBeFixed =
            "startTimeIsFixed" in patch ? !!patch.startTimeIsFixed : !!existing?.startTimeIsFixed;
          const safeStartTime = willBeFixed ? (patch.startTime ?? null) : null;
          return patchFn({
            data: {
              accessToken,
              plannedDayItemId: itemId,
              ...("daySegment" in patch ? { daySegment: patch.daySegment } : {}),
              ...("startTime" in patch || "startTimeIsFixed" in patch
                ? { startTime: safeStartTime ? `${safeStartTime}:00` : null }
                : {}),
              ...("estimatedDurationMinutes" in patch
                ? { estimatedDurationMinutes: patch.estimatedDurationMinutes ?? null }
                : {}),
              ...("startTimeIsFixed" in patch
                ? { startTimeIsFixed: !!patch.startTimeIsFixed }
                : {}),
              ...("minDurationSeconds" in patch
                ? { minDurationSeconds: patch.minDurationSeconds ?? 0 }
                : {}),
              ...("label" in patch && patch.label ? { label: patch.label } : {}),
              ...("symbol" in patch && patch.symbol ? { symbol: patch.symbol } : {}),
            },
          });
        }, t("planner:queueEditor.editFailed"))
      }
      onRemove={(itemId) =>
        void wrap(async () => {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) throw new Error(t("planner:queueEditor.notSignedIn"));
          return removeFn({ data: { accessToken, plannedDayItemId: itemId } });
        }, t("planner:queueEditor.removeFailed"))
      }
      onAddConcept={(c) => handleAdd(c, undefined, itemsRef.current.length)}
      onDropConcept={(payload: DropPayload, segment, _afterId, insertAt) =>
        handleAdd(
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
        )
      }
      onConvertToRoutine={(id, color) =>
        void wrap(async () => {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) throw new Error(t("planner:queueEditor.notSignedIn"));
          return convertFn({
            data: { accessToken, plannedDayItemId: id, routineColor: color },
          });
        }, t("planner:queueEditor.convertFailed"))
      }
      onAddChild={(parentId, concept) =>
        void wrap(async () => {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) throw new Error(t("planner:queueEditor.notSignedIn"));
          const childCount = itemsRef.current.filter((i) => i.parentItemId === parentId).length;
          return addFn({
            data: {
              accessToken,
              templateId,
              conceptKey: concept.conceptId,
              label: concept.label,
              symbol: concept.glyph,
              daySegment: "morning",
              minDurationSeconds: concept.defaultMinDurationSeconds ?? 0,
              estimatedDurationMinutes: concept.defaultEstimatedDurationMinutes ?? null,
              parentItemId: parentId,
              insertAt: childCount,
            },
          });
        }, t("planner:queueEditor.addChildFailed"))
      }
      onSaveAsToolboxRoutine={(itemId) =>
        wrap(async () => {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) throw new Error(t("planner:queueEditor.notSignedIn"));
          await saveAsRoutineFn({ data: { accessToken, plannedDayItemId: itemId } });
          requestContentTranslation();
          await refreshSavedRoutines();
          toast.success(t("planner:queueEditor.savedToToolbox"));
        }, t("planner:queueEditor.saveToToolboxFailed"))
      }
    />
  );
}
