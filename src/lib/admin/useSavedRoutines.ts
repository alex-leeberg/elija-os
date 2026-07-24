import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import {
  deleteSavedRoutineFn,
  listSavedRoutinesFn,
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

export function useSavedRoutines(options?: { includeArchived?: boolean }) {
  const includeArchived = !!options?.includeArchived;
  const listFn = useServerFn(listSavedRoutinesFn);
  const deleteFn = useServerFn(deleteSavedRoutineFn);
  const updateFn = useServerFn(updateSavedRoutineFn);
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
      await refresh();
    },
    [updateFn, refresh],
  );

  return { routines, refresh, remove, update };
}

export const SAVED_ROUTINE_DRAG_MIME = "application/x-elija-saved-routine";
