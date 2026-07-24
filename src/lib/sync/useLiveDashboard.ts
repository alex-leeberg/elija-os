import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";

import { supabase } from "@/integrations/supabase/client";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { leadingDebounce } from "@/lib/sync/leadingDebounce";
import { getLiveDashboardStateFn } from "@/server/adminLive.functions";

export type LiveCompletedItem = {
  id: string;
  conceptId: string;
  label: string;
  symbol: string;
  completedAt: string;
  position: number;
};

export type LiveDeviceSnapshot = {
  deviceId: string;
  deviceName: string;
  lastSnapshotAt: string | null;
  lastSnapshotSlot: string | null;
  lastSnapshotVersion: number | null;
};

/**
 * Reads completed-today items + device snapshot freshness for /admin/live.
 *
 * Realtime-only completion mirroring; device online state still flows
 * through `useDevicePresenceAdmin`. We surface `last_snapshot_at` from
 * `elija_devices` here so the dashboard can render a fresh/stale badge
 * (Phase 11 offline hardening).
 */
export function useLiveDashboard(familyId: string | null) {
  const fetchState = useServerFn(getLiveDashboardStateFn);
  const [completedToday, setCompletedToday] = useState<LiveCompletedItem[]>([]);
  const [deviceSnapshots, setDeviceSnapshots] = useState<LiveDeviceSnapshot[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const inFlightRef = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const result = await fetchState({ data: { accessToken } });
      setCompletedToday(result.completedToday);
      setDeviceSnapshots(
        (result.devices ?? []).map((d) => ({
          deviceId: d.deviceId,
          deviceName: d.deviceName,
          lastSnapshotAt: d.lastSnapshotAt ?? null,
          lastSnapshotSlot: d.lastSnapshotSlot ?? null,
          lastSnapshotVersion: d.lastSnapshotVersion ?? null,
        })),
      );
      setHydrated(true);
    } catch {
      /* silent — the live queue page renders fine with stale data */
    } finally {
      inFlightRef.current = false;
    }
  }, [fetchState]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!familyId) return;
    // Phase 1 — leading-edge debounce + exponential-backoff resubscribe so
    // bursts of Store-B writes coalesce into a single refresh and the channel
    // self-heals after CHANNEL_ERROR / CLOSED / TIMED_OUT.
    const debounced = leadingDebounce(() => void refresh(), 300);
    let backoffMs = 1000;
    let retryTimer: number | null = null;
    let cancelled = false;
    let reconnecting = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    function connect() {
      if (cancelled) return;
      channel = supabase
        .channel(`admin-live:${familyId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "planned_day_items",
            filter: `family_id=eq.${familyId}`,
          },
          () => debounced.call(),
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            backoffMs = 1000;
            reconnecting = false;
            return;
          }
          if (status !== "CHANNEL_ERROR" && status !== "CLOSED" && status !== "TIMED_OUT") return;
          // Guard against the recursive CLOSED storm: removeChannel() emits
          // another CLOSED synchronously into this very callback, which used
          // to re-enter and blow the stack. One teardown per disconnect.
          if (reconnecting || cancelled) return;
          reconnecting = true;
          const ch = channel;
          channel = null;
          queueMicrotask(() => {
            if (ch) void supabase.removeChannel(ch);
          });
          const wait = Math.min(backoffMs, 30_000);
          retryTimer = window.setTimeout(() => {
            reconnecting = false;
            connect();
          }, wait);
          backoffMs = Math.min(backoffMs * 2, 30_000);
        });
    }
    connect();
    return () => {
      cancelled = true;
      debounced.cancel();
      if (retryTimer) window.clearTimeout(retryTimer);
      if (channel) void supabase.removeChannel(channel);
    };

  }, [familyId, refresh]);

  return { completedToday, deviceSnapshots, hydrated, refresh };
}
