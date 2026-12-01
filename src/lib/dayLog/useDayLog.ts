/**
 * useDayLog — one shared subscription to "what the day recorded".
 *
 * Mirrors `useKidMessages` on purpose: same fetch/reload/realtime shape, so the
 * two protocol layers (sentences and log entries) behave identically and the
 * live plan and the history read through exactly one hook.
 */
import { useCallback, useEffect, useId, useState } from "react";
import { useServerFn } from "@tanstack/react-start";

import type { DayLogChip } from "@elija-os/core/dayFeed/logChip";

import { supabase } from "@/integrations/supabase/client";
import { subscribeDayLogReload } from "@/lib/dayLog/dayLogBus";
import { useLiveState } from "@/lib/live/LiveStateProvider";
import { useElijaDayKey } from "@/lib/planner/useElijaDayKey";
import { leadingDebounce } from "@/lib/sync/leadingDebounce";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";

import { listDayLogFn } from "@/server/dayLog.functions";

const POLL_MS = 45_000;

export type UseDayLog = {
  chips: DayLogChip[];
  isLoading: boolean;
  reload: () => Promise<void>;
};

/**
 * @param dayKey the day to read; `null` disables the hook entirely (history
 *               surfaces that are not mounted must not fetch).
 */
export function useDayLog(dayKey: string | null): UseDayLog {
  const listFn = useServerFn(listDayLogFn);
  const [chips, setChips] = useState<DayLogChip[]>([]);
  const [loadedDayKey, setLoadedDayKey] = useState<string | null>(null);
  const liveDayKey = useElijaDayKey();
  const { familyId } = useLiveState();
  const instanceId = useId().replace(/:/g, "");

  const reload = useCallback(async () => {
    if (!dayKey) {
      setChips([]);
      setLoadedDayKey(null);
      return;
    }
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      const res = await listFn({ data: { accessToken, dayKey } });
      setChips(res.chips as DayLogChip[]);
    } catch {
      /* the timeline never breaks because of the protocol layer */
    } finally {
      setLoadedDayKey(dayKey);
    }
  }, [dayKey, listFn]);

  useEffect(() => {
    void reload();
    if (!dayKey) return;
    const id = window.setInterval(() => void reload(), POLL_MS);
    return () => window.clearInterval(id);
  }, [dayKey, reload]);

  // A tap in the talker or a parent's later addition shows up at once.
  useEffect(() => subscribeDayLogReload(() => void reload()), [reload]);

  // Other devices publish directly into the canonical source tables. Listen to
  // all five instead of waiting for the polling fallback.
  useEffect(() => {
    if (!dayKey || !familyId) return;
    const debounced = leadingDebounce(() => void reload(), 200);
    const channel = supabase.channel(`day-log-${familyId}-${dayKey}-${instanceId}`);
    for (const table of [
      "nutrition_log_entries",
      "health_observations",
      "daily_metric_entries",
      "daily_logbook_entries",
      "documents_registry",
    ]) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `family_id=eq.${familyId}` },
        () => debounced.call(),
      );
    }
    channel.subscribe();
    return () => {
      debounced.cancel();
      void supabase.removeChannel(channel);
    };
  }, [dayKey, familyId, instanceId, reload]);

  // 03:00 rollover and "pull tomorrow forward" both move the horizon.
  useEffect(() => {
    void reload();
  }, [liveDayKey, reload]);

  return { chips, isLoading: Boolean(dayKey) && loadedDayKey !== dayKey, reload };
}
