import { useServerFn } from "@tanstack/react-start";
import { requestContentTranslation } from "@/lib/i18n/requestTranslation";
import { useCallback, useEffect, useState } from "react";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import {
  deleteSavedRoutineFn,
  listSavedRoutinesFn,
  previewSavedRoutineReachFn,
  propagateSavedRoutineFn,
  replaceSavedRoutineStepsFn,
  updateSavedRoutineFn,
} from "@/server/plannerSync.functions";

export type SavedRoutineItem = {
  id: string;
  position: number;
  concept_key: string;
  label: string;
  symbol: string;
  day_segment: string;
  min_duration_seconds: number;
  estimated_duration_minutes: number | null;
};

export type SavedRoutine = {
  id: string;
  name: string;
  symbol: string;
  routine_color: string;
  is_archived?: boolean;
  updated_at: string;
  items: SavedRoutineItem[];
};

export type SavedRoutineStepInput = {
  conceptKey: string;
  label: string;
  symbol: string;
  minDurationSeconds: number;
  estimatedDurationMinutes: number | null;
};

export function useSavedRoutines(options?: { includeArchived?: boolean }) {
  const includeArchived = !!options?.includeArchived;
  const listFn = useServerFn(listSavedRoutinesFn);
  const deleteFn = useServerFn(deleteSavedRoutineFn);
  const updateFn = useServerFn(updateSavedRoutineFn);
  const replaceStepsFn = useServerFn(replaceSavedRoutineStepsFn);
  const reachFn = useServerFn(previewSavedRoutineReachFn);
  const propagateFn = useServerFn(propagateSavedRoutineFn);
  const [routines, setRoutines] = useState<SavedRoutine[]>([]);

  const refresh = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      const result = (await listFn({ data: { accessToken, includeArchived } })) as
        | { routines: SavedRoutine[] }
        | null;
      setRoutines(result?.routines ?? []);
    } catch (err) {
      console.error("[useSavedRoutines] refresh failed", err);
    }
  }, [listFn, includeArchived]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const remove = useCallback(
    async (savedRoutineId: string) => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      await deleteFn({ data: { accessToken, savedRoutineId } });
      await refresh();
    },
    [deleteFn, refresh],
  );

  const update = useCallback(
    async (
      savedRoutineId: string,
      patch: { name?: string; symbol?: string; routineColor?: string; isArchived?: boolean },
    ) => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      await updateFn({ data: { accessToken, savedRoutineId, ...patch } });
      requestContentTranslation(patch.name ? [{ entityType: "saved_routine", entityId: savedRoutineId, field: "label", text: patch.name }] : []);
      await refresh();
    },
    [updateFn, refresh],
  );

  const replaceSteps = useCallback(
    async (savedRoutineId: string, steps: SavedRoutineStepInput[]) => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("no-session");
      await replaceStepsFn({ data: { accessToken, savedRoutineId, steps } });
      requestContentTranslation(); // new step ids: the sweep picks them up
      await refresh();
    },
    [replaceStepsFn, refresh],
  );

  const reach = useCallback(
    async (savedRoutineId: string) => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("no-session");
      return (await reachFn({ data: { accessToken, savedRoutineId } })) as {
        template: number;
        future: number;
        today: number;
        past: number;
      };
    },
    [reachFn],
  );

  const propagate = useCallback(
    async (
      savedRoutineId: string,
      targets: { templates: boolean; futureDays: boolean; today: boolean },
    ) => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("no-session");
      return propagateFn({ data: { accessToken, savedRoutineId, targets } });
    },
    [propagateFn],
  );

  return { routines, refresh, remove, update, replaceSteps, reach, propagate };
}

export const SAVED_ROUTINE_DRAG_MIME = "application/x-elija-saved-routine";
