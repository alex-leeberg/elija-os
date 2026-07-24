/**
 * LiveStateProviderInner — the heavy worker for `<LiveStateProvider>`.
 *
 * Imports `@/server/*` server-fn modules statically. Because this file is
 * lazy-loaded via React.lazy from the public `LiveStateProvider.tsx`, it
 * lands in its own code-split chunk and is NOT processed in the root SSR
 * pre-bundle — which means the TanStack serverFn splitter has time to
 * whitelist it before the import-protection plugin scans its `@/server/*`
 * imports. Keep this file out of any eager root-tree import path.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useServerFn } from "@tanstack/react-start";

import { supabase } from "@/integrations/supabase/client";
import type { PlannerQueueItem } from "@/types/elija";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { leadingDebounce } from "@/lib/sync/leadingDebounce";
import {
  getAdminPlannerSyncStateRpc as getAdminPlannerSyncState,
  getAdminSymbolsRpc as getAdminSymbols,
  getKidViewSettingsRpc as getKidViewSettings,
} from "./liveStateRpc.functions";

import {
  LiveStateContext,
  type LiveAdminConcept,
  type LiveAvailableTag,
  type LiveKidViewSettings,
  type LiveMatrixAsset,
  type LiveStateContextValue,
  type LiveStateStatus,
} from "./liveStateContext";

export default function LiveStateProviderInner({ children }: { children: ReactNode }) {
  const fetchSyncState = useServerFn(getAdminPlannerSyncState);
  const fetchSymbols = useServerFn(getAdminSymbols);
  const fetchKidViewSettings = useServerFn(getKidViewSettings);
  const [hasAdminSession, setHasAdminSession] = useState(false);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [livePlannerQueueToday, setLivePlannerQueueToday] = useState<
    PlannerQueueItem[] | null
  >(null);
  const [liveMatrixAssets, setLiveMatrixAssets] = useState<LiveMatrixAsset[] | null>(null);
  const [liveConcepts, setLiveConcepts] = useState<LiveAdminConcept[] | null>(null);
  const [liveAvailableTags, setLiveAvailableTags] = useState<LiveAvailableTag[] | null>(null);
  const [liveKidViewSettings, setLiveKidViewSettings] = useState<LiveKidViewSettings | null>(null);
  const [status, setStatus] = useState<LiveStateStatus>("idle");
  const inFlightRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setHasAdminSession(Boolean(data.session));
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (!mounted) return;
      setHasAdminSession(Boolean(session));
      if (!session) {
        setFamilyId(null);
        setLivePlannerQueueToday(null);
        setLiveMatrixAssets(null);
        setLiveConcepts(null);
        setLiveAvailableTags(null);
        setLiveKidViewSettings(null);
        setStatus("idle");
      }
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const refresh = useCallback(async () => {
    if (inFlightRef.current) return;
    if (!hasAdminSession) return;
    inFlightRef.current = true;
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) {
        setStatus("idle");
        return;
      }
      setStatus((s) => (s === "ready" ? "ready" : "loading"));
      const [syncResult, symbolsResult, kidViewSettingsResult] = await Promise.all([
        fetchSyncState({ data: { accessToken } }) as Promise<{
          familyId: string;
          plannerQueueToday: PlannerQueueItem[];
        }>,
        fetchSymbols({ data: { accessToken } }).catch(() => null) as Promise<{
          matrixAssets?: LiveMatrixAsset[];
          concepts?: LiveAdminConcept[];
          availableTags?: LiveAvailableTag[];
        } | null>,
        fetchKidViewSettings({ data: { accessToken } }).catch(() => null) as Promise<
          LiveKidViewSettings | null
        >,
      ]);
      setFamilyId(syncResult.familyId);
      setLivePlannerQueueToday(syncResult.plannerQueueToday ?? []);
      if (symbolsResult) {
        setLiveMatrixAssets(symbolsResult.matrixAssets ?? []);
        setLiveConcepts(symbolsResult.concepts ?? []);
        setLiveAvailableTags(symbolsResult.availableTags ?? []);
      }
      if (kidViewSettingsResult) {
        setLiveKidViewSettings(kidViewSettingsResult);
      }
      setStatus("ready");
    } catch {
      setStatus("error");
    } finally {
      inFlightRef.current = false;
    }
  }, [fetchSyncState, fetchSymbols, fetchKidViewSettings, hasAdminSession]);

  useEffect(() => {
    if (!hasAdminSession) return;
    void refresh();
    function onVisibility() {
      if (document.visibilityState === "visible") void refresh();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [hasAdminSession, refresh]);

  useEffect(() => {
    if (!familyId) return;
    const debounced = leadingDebounce(() => void refresh(), 300);
    let backoffMs = 1000;
    let retryTimer: number | null = null;
    let cancelled = false;
    let reconnecting = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    function connect() {
      if (cancelled) return;
      channel = supabase
        .channel(`live-state:${familyId}`)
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
        .subscribe((s) => {
          if (s === "SUBSCRIBED") {
            backoffMs = 1000;
            reconnecting = false;
            return;
          }
          if (s !== "CHANNEL_ERROR" && s !== "CLOSED" && s !== "TIMED_OUT") return;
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

  const value = useMemo<LiveStateContextValue>(
    () => ({
      hasAdminSession,
      familyId,
      livePlannerQueueToday,
      liveMatrixAssets,
      liveConcepts,
      liveAvailableTags,
      liveKidViewSettings,
      status,
      refresh,
    }),
    [
      hasAdminSession,
      familyId,
      livePlannerQueueToday,
      liveMatrixAssets,
      liveConcepts,
      liveAvailableTags,
      liveKidViewSettings,
      status,
      refresh,
    ],
  );

  return <LiveStateContext.Provider value={value}>{children}</LiveStateContext.Provider>;
}
