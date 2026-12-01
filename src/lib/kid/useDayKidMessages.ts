/**
 * useDayKidMessages — the sentences of ONE finished day, read-only.
 *
 * The live inbox (`useKidMessages`) shows what is still open today. The history
 * shows the day as it was: every sentence stays, including the ones a parent
 * already dismissed, and nothing can be changed.
 */
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";

import {
  activeKidMessages,
  type KidMessage,
  type KidMessageRow,
} from "@elija-os/core/kid/childMessages";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { listKidMessagesFn } from "@/server/kidMessages.functions";

export type UseDayKidMessages = {
  messages: KidMessage[];
  childName: string;
  childPhotoUrl: string | null;
  isLoading: boolean;
};

/** @param dayKey the finished day to read; `null` disables the hook. */
export function useDayKidMessages(dayKey: string | null): UseDayKidMessages {
  const listFn = useServerFn(listKidMessagesFn);
  const [rows, setRows] = useState<KidMessageRow[]>([]);
  const [childName, setChildName] = useState("");
  const [childPhotoUrl, setChildPhotoUrl] = useState<string | null>(null);
  const [loadedDayKey, setLoadedDayKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!dayKey) {
      setRows([]);
      setLoadedDayKey(null);
      return;
    }
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      const res = await listFn({ data: { accessToken, dayKey } });
      setRows(res.rows as KidMessageRow[]);
      setChildName(res.childName);
      setChildPhotoUrl(res.childPhotoUrl);
    } catch {
      /* the history never breaks because of the protocol layer */
    } finally {
      setLoadedDayKey(dayKey);
    }
  }, [dayKey, listFn]);

  useEffect(() => {
    void load();
  }, [load]);

  return {
    messages: activeKidMessages(rows, Date.now(), { includeDismissed: true }),
    childName,
    childPhotoUrl,
    isLoading: Boolean(dayKey) && loadedDayKey !== dayKey,
  };
}
