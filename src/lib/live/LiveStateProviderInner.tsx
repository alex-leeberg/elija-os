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
import { createFocusReporter, EMPTY_FOCUS_STATE, reconcileFocusState, type FocusState } from "@elija-os/core/kid/focusSync";
import { commandKidFocusFn, observeKidFocusFn } from "@/lib/kid/kidFocus.functions";
import {
  busHasNewerStamp,
  publishDayStamp,
  shouldApplyDayStamp,
  subscribeDayStamp,
  type DayStamp,
} from "@/lib/live/dayRevisionBus";

import type { PlannerQueueItem } from "@/types/elija";
import { clearPlanSnapshot, readPlanSnapshot, writePlanSnapshot, type PlanSnapshot } from "@/lib/offline/planSnapshot";
import { clearOfflineReadiness, reportPlanReady } from "@/lib/offline/offlineReadinessStore";
import { elijaDayKey } from "@/lib/time/berlinNow";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { leadingDebounce } from "@/lib/sync/leadingDebounce";
import { KID_SETTINGS_CHANGED_EVENT, parseKidSettingsPing } from "@/lib/live/kidSettingsChangeBus";
import { mapLiveEventToNavigationAction, type LiveNavigationAction } from "./liveNavigationState";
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

export const PICTURE_REFRESH_INTERVAL_MS = 30 * 60 * 1000;

export default function LiveStateProviderInner({ children }: { children: ReactNode }) {
  const fetchSyncState = useServerFn(getAdminPlannerSyncState);
  const fetchSymbols = useServerFn(getAdminSymbols);
  const fetchKidViewSettings = useServerFn(getKidViewSettings);
  const sendFocusCommand = useServerFn(commandKidFocusFn);
  const sendFocusObservation = useServerFn(observeKidFocusFn);
  const [kidFocus, setKidFocus] = useState<FocusState | null>(null);
  const focusScope = useRef<string | null>(null);
  const focusSequence = useRef(0);
  const applyFocusState = useCallback((next: FocusState) => {
    focusSequence.current = Math.max(focusSequence.current, next.commandSequence);
    setKidFocus((previous) => reconcileFocusState(previous, next));
  }, []);
  const commandKidFocus = useCallback(async (open: boolean) => {
    const scope = focusScope.current;
    const accessToken = await getFreshAccessToken();
    if (!accessToken) throw new Error("no-session");
    if (!scope || scope !== focusScope.current) return;
    const next = await sendFocusCommand({ data: { accessToken, open } });
    if (scope === focusScope.current) applyFocusState(next);
  }, [sendFocusCommand, applyFocusState]);
  const focusReporter = useMemo(() => createFocusReporter<{ open: boolean; sequence: number; scope: string | null }>(
    async ({ open, sequence, scope }) => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken || !scope || scope !== focusScope.current || sequence !== focusSequence.current) return;
      const next = await sendFocusObservation({ data: { accessToken, open, sequence } });
      if (next && scope === focusScope.current) applyFocusState(next);
    },
    (value) => Boolean(value.scope) && value.scope === focusScope.current && value.sequence === focusSequence.current,
  ), [sendFocusObservation, applyFocusState]);
  const reportKidFocus = useCallback((open: boolean, sequence: number) =>
    focusReporter({ open, sequence, scope: focusScope.current }), [focusReporter]);
  const [hasAdminSession, setHasAdminSession] = useState(false);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [livePlannerQueueToday, setLivePlannerQueueToday] = useState<
    PlannerQueueItem[] | null
  >(null);
  // The day the queue belongs to. Follows the parent's "Morgigen Plan laden"
  // look-ahead, so the child screen never lags a day behind the parent.
  const [liveDayKey, setLiveDayKey] = useState<string | null>(null);
  const [liveMatrixAssets, setLiveMatrixAssets] = useState<LiveMatrixAsset[] | null>(null);
  const [activeSymbolSetId, setActiveSymbolSetId] = useState<string | null>(null);
  const [liveConcepts, setLiveConcepts] = useState<LiveAdminConcept[] | null>(null);
  const [liveAvailableTags, setLiveAvailableTags] = useState<LiveAvailableTag[] | null>(null);
  const [liveKidViewSettings, setLiveKidViewSettings] = useState<LiveKidViewSettings | null>(null);
  const [status, setStatus] = useState<LiveStateStatus>("idle");
  const [latestNavigationAction, setLatestNavigationAction] = useState<{
    action: LiveNavigationAction;
    at: string;
  } | null>(null);
  const inFlightRef = useRef(false);
  const trailingRefreshRef = useRef(false);
  const appliedStampRef = useRef<DayStamp | null>(null);
  /* Flugmodus-Garantie: read-only emergency copy of today (no outbox, never written back). */
  const userIdRef = useRef<string | null>(null);
  const snapRef = useRef<Partial<PlanSnapshot>>({});
  const liveLoadedRef = useRef(false);
  const hydrateFromSnapshot = useCallback(() => {
    const userId = userIdRef.current;
    if (!userId || liveLoadedRef.current) return;
    const snap = readPlanSnapshot(userId, elijaDayKey());
    if (!snap) return;
    snapRef.current = snap;
    setFamilyId(snap.familyId);
    setLiveDayKey(snap.liveDayKey);
    setLivePlannerQueueToday((cur) => cur ?? snap.queue);
    if (snap.matrixAssets) setLiveMatrixAssets((cur) => cur ?? snap.matrixAssets);
    setActiveSymbolSetId((cur) => cur ?? snap.activeSymbolSetId);
    if (snap.concepts) setLiveConcepts((cur) => cur ?? snap.concepts);
    if (snap.availableTags) setLiveAvailableTags((cur) => cur ?? snap.availableTags);
    if (snap.kidViewSettings) setLiveKidViewSettings((cur) => cur ?? snap.kidViewSettings);
    reportPlanReady(true);
  }, []);

  // One narrow focus read owner. Never refetch the planner/pictures for a tap.
  useEffect(() => {
    focusScope.current = familyId;
    focusSequence.current = 0;
    setKidFocus(null);
    if (!familyId) return;
    let cancelled = false;
    let reading = false;
    const read = async () => {
      if (reading || cancelled) return;
      reading = true;
      try {
        const { data, error } = await supabase.from("kid_focus_state").select("*").eq("family_id", familyId).maybeSingle();
        if (cancelled || error) return;
        applyFocusState(data ? {
          commandSequence: Number(data.command_sequence), commandOpen: data.command_open, commandAt: data.command_at,
          observedOpen: data.observed_open, observedSequence: Number(data.observed_sequence), observedAt: data.observed_at,
        } : EMPTY_FOCUS_STATE);
      } finally { reading = false; }
    };
    void read();
    const onFocusVisible = () => {
      if (document.visibilityState === "visible") void read();
    };
    document.addEventListener("visibilitychange", onFocusVisible);
    window.addEventListener("online", onFocusVisible);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void read(); }, 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onFocusVisible);
      window.removeEventListener("online", onFocusVisible);
    };
  }, [familyId, applyFocusState]);

  useEffect(() => {
    let mounted = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      userIdRef.current = data.session?.user.id ?? null;
      setHasAdminSession(Boolean(data.session));
      // Offline boot: show today's stored copy at once; live data replaces it.
      if (data.session && typeof navigator !== "undefined" && navigator.onLine === false) hydrateFromSnapshot();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (session) userIdRef.current = session.user.id;
      setHasAdminSession(Boolean(session));
      if (event === "SIGNED_OUT") { clearPlanSnapshot(); clearOfflineReadiness(); userIdRef.current = null; }
      if (!session) {
        setFamilyId(null);
        setLivePlannerQueueToday(null);
        setLiveMatrixAssets(null);
        setActiveSymbolSetId(null);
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
  }, [hydrateFromSnapshot]);

  const refresh = useCallback(async () => {
    if (inFlightRef.current) {
      trailingRefreshRef.current = true;
      return;
    }
    if (!hasAdminSession) return;
    inFlightRef.current = true;
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) {
        hydrateFromSnapshot();
        setStatus("idle");
        return;
      }
      setStatus((s) => (s === "ready" ? "ready" : "loading"));
      const syncPromise = fetchSyncState({ data: { accessToken } }) as Promise<{
          familyId: string;
          liveDayKey?: string | null;
          plannerQueueToday: PlannerQueueItem[];
          plannedDayId?: string | null;
          flowRevision: number;
        }>;
      const symbolsPromise =
        fetchSymbols({ data: { accessToken } }).catch(async () => {
          // A freshly rotated session can race signed symbol URLs. One bounded
          // retry keeps every Brain/Plan surface on images without retry loops.
          const retryToken = await getFreshAccessToken();
          if (!retryToken) return null;
          return fetchSymbols({ data: { accessToken: retryToken } }).catch(() => null);
        }) as Promise<{
          matrixAssets?: LiveMatrixAsset[];
          activeSymbolSetId?: string | null;
          concepts?: LiveAdminConcept[];
          availableTags?: LiveAvailableTag[];
        } | null>;
      const kidViewSettingsPromise = fetchKidViewSettings({ data: { accessToken } }).catch(
        () => null,
      ) as Promise<LiveKidViewSettings | null>;

      // The queue drives the tiny global Now picture. Apply it as soon as its
      // focused request resolves instead of waiting for symbols/settings too.
      const syncResult = await syncPromise;
      // Lineage, not just the counter: a rebuilt day (public demo) starts over
      // at revision 1, and a `>=` guard on the counter alone froze this view on
      // the day that no longer exists.
      const stamp: DayStamp = {
        dayId: syncResult.plannedDayId ?? null,
        revision: Number(syncResult.flowRevision ?? 0),
      };
      if (shouldApplyDayStamp(appliedStampRef.current, stamp)) {
        appliedStampRef.current = stamp;
        publishDayStamp(syncResult.familyId, stamp);
        setFamilyId(syncResult.familyId);
        setLivePlannerQueueToday(syncResult.plannerQueueToday ?? []);
      }
      // Outside the stamp guard on purpose: the day key may change (03:00
      // rollover, look-ahead) while the revision lineage says "nothing new".
      if (syncResult.liveDayKey) setLiveDayKey(syncResult.liveDayKey);

      const [symbolsResult, kidViewSettingsResult] = await Promise.all([
        symbolsPromise,
        kidViewSettingsPromise,
      ]);
      if (symbolsResult) {
        setLiveMatrixAssets(symbolsResult.matrixAssets ?? []);
        setActiveSymbolSetId(symbolsResult.activeSymbolSetId ?? null);
        setLiveConcepts(symbolsResult.concepts ?? []);
        setLiveAvailableTags(symbolsResult.availableTags ?? []);
      }
      if (kidViewSettingsResult) {
        setLiveKidViewSettings(kidViewSettingsResult);
      }
      liveLoadedRef.current = true;
      const userId = userIdRef.current;
      if (userId) {
        const prev = snapRef.current;
        const next: PlanSnapshot = {
          userId, dayKey: elijaDayKey(), savedAt: Date.now(),
          familyId: syncResult.familyId,
          liveDayKey: syncResult.liveDayKey ?? null,
          queue: syncResult.plannerQueueToday ?? [],
          matrixAssets: symbolsResult?.matrixAssets ?? prev.matrixAssets ?? null,
          activeSymbolSetId: symbolsResult ? symbolsResult.activeSymbolSetId ?? null : prev.activeSymbolSetId ?? null,
          concepts: symbolsResult?.concepts ?? prev.concepts ?? null,
          availableTags: symbolsResult?.availableTags ?? prev.availableTags ?? null,
          kidViewSettings: kidViewSettingsResult ?? prev.kidViewSettings ?? null,
        };
        snapRef.current = next;
        reportPlanReady(writePlanSnapshot(next));
      }
      setStatus("ready");
    } catch {
      // No network: fall back to today's stored copy instead of an empty screen.
      hydrateFromSnapshot();
      setStatus("error");
    } finally {
      inFlightRef.current = false;
      if (trailingRefreshRef.current) {
        trailingRefreshRef.current = false;
        queueMicrotask(() => void refresh());
      }
    }
  }, [fetchSyncState, fetchSymbols, fetchKidViewSettings, hasAdminSession, hydrateFromSnapshot]);

  useEffect(() => {
    if (!hasAdminSession) return;
    void refresh();
    function onVisibility() {
      if (document.visibilityState === "visible") void refresh();
    }
    const onWake = () => void refresh();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onWake);
    window.addEventListener("pageshow", onWake);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onWake);
      window.removeEventListener("pageshow", onWake);
    };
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
          (payload) => {
            const eventType = String((payload.new as { event_type?: unknown } | null)?.event_type ?? "");
            const action = mapLiveEventToNavigationAction(eventType);
            if (action) setLatestNavigationAction({ action, at: new Date().toISOString() });
            debounced.call();
          },
        )
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "event_logs",
            filter: `family_id=eq.${familyId}`,
          },
          (payload) => {
            const eventType = String((payload.new as { event_type?: unknown } | null)?.event_type ?? "");
            const action = mapLiveEventToNavigationAction(eventType);
            if (action) setLatestNavigationAction({ action, at: new Date().toISOString() });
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
          (payload) => {
            const eventType = String((payload.new as { event_type?: unknown } | null)?.event_type ?? "");
            const action = mapLiveEventToNavigationAction(eventType);
            if (action) setLatestNavigationAction({ action, at: new Date().toISOString() });
            debounced.call();
          },
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "family_settings",
            filter: `family_id=eq.${familyId}`,
          },
          () => debounced.call(),
        )
        .on("postgres_changes", { event: "*", schema: "public", table: "kid_focus_state", filter: `family_id=eq.${familyId}` }, (payload) => {
          if (cancelled || focusScope.current !== familyId) return;
          const row = payload.new as Record<string, unknown>;
          if (!row.family_id) return;
          applyFocusState({
            commandSequence: Number(row.command_sequence ?? 0), commandOpen: row.command_open === true,
            commandAt: typeof row.command_at === "string" ? row.command_at : null,
            observedOpen: row.observed_open === true, observedSequence: Number(row.observed_sequence ?? 0),
            observedAt: typeof row.observed_at === "string" ? row.observed_at : null,
          });
        })
        /* Instant theme switch (Wave 8): the active theme lives on `families`,
           the themes on `symbol_sets`, the artwork on `symbol_assets`. Without
           these three listeners a theme change only reached whatever surface
           happened to remount — the kid view and the live plan needed a hard
           reload. All three tables are in the realtime publication. */
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "families",
            filter: `id=eq.${familyId}`,
          },
          () => debounced.call(),
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "symbol_sets",
            filter: `family_id=eq.${familyId}`,
          },
          () => debounced.call(),
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "symbol_assets",
            filter: `family_id=eq.${familyId}`,
          },
          () => debounced.call(),
        )
        /* Same-second feedback on the device that triggered the change, plus
           every other device in the family: the writer broadcasts, everyone
           re-reads without waiting for the WAL round-trip. */
        /* Kid View settings: apply the pinged value at once, then re-read. */
        .on("broadcast", { event: KID_SETTINGS_CHANGED_EVENT }, ({ payload }) => {
          const ping = parseKidSettingsPing(payload);
          if (ping.bearPresence) {
            const mode = ping.bearPresence;
            setLiveKidViewSettings((prev) => (prev ? { ...prev, bearPresence: mode } : prev));
          }
          debounced.call();
        })
        .on("broadcast", { event: "symbols:changed" }, () => {
          // Fan out to per-activity readers (focus icon) without a second channel object.
          window.dispatchEvent(new CustomEvent("symbols:changed", { detail: { familyId } }));
          debounced.call();
        })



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
  }, [familyId, refresh, applyFocusState]);

  // Cross-view safety net: if the parent view already saw a newer revision,
  // this projection catches up even when our own channel missed the event.
  useEffect(() => {
    if (!familyId) return;
    if (busHasNewerStamp(familyId, appliedStampRef.current)) void refresh();
    return subscribeDayStamp(familyId, (stamp) => {
      const applied = appliedStampRef.current;
      if (!applied || applied.dayId !== stamp.dayId || stamp.revision > applied.revision) {
        void refresh();
      }
    });
  }, [familyId, refresh, applyFocusState]);

  // The demo rebuild swaps today's day row out from under a visitor; returning
  // to the tab must re-read instead of trusting the last realtime event.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  // An all-day kid view on a charging iPad never fires `visibilitychange`, so
  // picture links are re-read on a clock well inside their signature lifetime.
  useEffect(() => {
    if (!hasAdminSession) return;
    const timer = window.setInterval(() => void refresh(), PICTURE_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [hasAdminSession, refresh]);


  const value = useMemo<LiveStateContextValue>(
    () => ({
      hasAdminSession,
      familyId,
      liveDayKey,
      livePlannerQueueToday,
      liveMatrixAssets,
      activeSymbolSetId,
      liveConcepts,
      liveAvailableTags,
      liveKidViewSettings,
      status,
      latestNavigationAction,
      kidFocus,
      commandKidFocus,
      reportKidFocus,
      refresh,
    }),
    [
      hasAdminSession,
      familyId,
      liveDayKey,
      livePlannerQueueToday,
      liveMatrixAssets,
      activeSymbolSetId,
      liveConcepts,
      liveAvailableTags,
      liveKidViewSettings,
      status,
      latestNavigationAction,
      kidFocus,
      commandKidFocus,
      reportKidFocus,
      refresh,
    ],
  );

  return <LiveStateContext.Provider value={value}>{children}</LiveStateContext.Provider>;
}
