import { useCallback, useEffect, useState } from "react";
import {
  isNightActive,
  isNightPaused,
  parentNightBanner,
  resolveKidDayView,
  type KidNightState,
} from "@elija-os/core/kid/nightMode";
import { supabase } from "@/integrations/supabase/client";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { berlinHHMM, elijaDayKey } from "@/lib/time/berlinNow";
import {
  getKidNightStateFn,
  releaseKidNightFn,
  setKidNightPausedFn,
  startKidNightFn,
} from "@/lib/kid/kidNight.functions";

type State = KidNightState & { latestWake: string | null; quickConcepts?: string[] };
const EMPTY: State = { startedAt: null, releasedAt: null, pausedAt: null, latestWake: null, quickConcepts: [] };
const BUS = "elija:kid-night";
const POLL_MS = 20_000;

/** Shared night state for Kid View and Parent Live (poll + same-tab bus). */
export function useKidNightState() {
  const [state, setState] = useState<State>(EMPTY);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const next = (await getKidNightStateFn({ data: { accessToken } })) as State;
      setState(next);
    } catch {
      /* offline: keep the last known night */
    }
  }, []);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => {
      void refresh();
      setTick((t) => t + 1);
    }, POLL_MS);
    const onBus = (e: Event) => {
      const detail = (e as CustomEvent<Partial<State>>).detail;
      if (detail) setState((s) => ({ ...s, ...detail }));
    };
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    window.addEventListener(BUS, onBus);
    document.addEventListener("visibilitychange", onVisible);
    // Realtime: the other device starting/ending the night shows within a second.
    const channel = supabase
      .channel(`kid-night-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "family_settings" }, () => {
        void refresh();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
      window.clearInterval(id);
      window.removeEventListener(BUS, onBus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const startNight = useCallback(async () => {
    const startedAt = new Date().toISOString();
    window.dispatchEvent(new CustomEvent(BUS, { detail: { startedAt, pausedAt: null } }));
    try {
      const accessToken = await getFreshAccessToken();
      if (accessToken) await startKidNightFn({ data: { accessToken } });
    } catch {
      /* the child's screen never shows an error */
    }
  }, []);

  const releaseNight = useCallback(async () => {
    const releasedAt = new Date().toISOString();
    window.dispatchEvent(new CustomEvent(BUS, { detail: { releasedAt, pausedAt: null } }));
    const accessToken = await getFreshAccessToken();
    if (accessToken) await releaseKidNightFn({ data: { accessToken } });
  }, []);

  const setPaused = useCallback(async (paused: boolean) => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) throw new Error("no session");
    const res = await setKidNightPausedFn({ data: { accessToken, paused } });
    window.dispatchEvent(new CustomEvent(BUS, { detail: { pausedAt: res.pausedAt } }));
  }, []);

  void tick;
  const now = new Date();
  const startedDayKey = state.startedAt ? elijaDayKey(new Date(state.startedAt)) : null;
  const todayKey = elijaDayKey(now);
  const kidView = resolveKidDayView({
    state,
    nowHHMM: berlinHHMM(now),
    todayKey,
    startedDayKey,
    latestWake: state.latestWake,
  });
  return {
    state,
    active: isNightActive(state),
    paused: isNightPaused(state),
    quickConcepts: state.quickConcepts ?? [],
    pauseNight: () => setPaused(true),
    resumeNight: () => setPaused(false),
    kidView,
    banner: parentNightBanner({ state, todayKey, startedDayKey, startedHHMM: state.startedAt ? berlinHHMM(new Date(state.startedAt)) : null }),
    startNight,
    releaseNight,
    refresh,
  };
}
