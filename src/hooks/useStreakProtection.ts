import { useCallback, useEffect, useRef, useState } from "react";
import { useLiveState } from "@/lib/live/LiveStateProvider";
import { supabase } from "@/integrations/supabase/client";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getStreakProtectionFn, resolveStreakProtectionFn, setStreakProtectionFn } from "@/lib/kid/streakProtection.functions";
import { type StreakState, readStreakState } from "@/lib/kid/streakGuard";

const BUS = "elija:streak-protection";
export function publishStreakProtection(familyId: string | null, state: unknown) {
  window.dispatchEvent(new CustomEvent(BUS, { detail: { familyId, state } }));
}

export function useStreakProtection() {
  const { familyId, liveDayKey } = useLiveState();
  const [snapshot, setSnapshot] = useState<{ familyId: string; enabled: boolean; state: StreakState } | null>(null);
  const currentFamily = useRef(familyId);
  currentFamily.current = familyId;
  const refresh = useCallback(async () => {
    if (!familyId) return;
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const result = await getStreakProtectionFn({ data: { accessToken } });
    if (currentFamily.current === familyId) setSnapshot({ familyId, enabled: result.enabled, state: readStreakState(result.state) });
  }, [familyId]);
  useEffect(() => {
    if (!familyId) return;
    const safeRefresh = () => void refresh().catch(() => {});
    safeRefresh();
    const interval = window.setInterval(safeRefresh, 5000);
    const onBus = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.familyId === familyId) setSnapshot((prev) => ({ familyId, enabled: prev?.enabled ?? true, state: readStreakState(detail.state) }));
    };
    const channel = supabase.channel(`streak:${familyId}:${Math.random()}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "family_settings", filter: `family_id=eq.${familyId}` }, safeRefresh).subscribe();
    window.addEventListener(BUS, onBus);
    document.addEventListener("visibilitychange", safeRefresh);
    return () => { window.clearInterval(interval); window.removeEventListener(BUS, onBus); document.removeEventListener("visibilitychange", safeRefresh); void supabase.removeChannel(channel); };
  }, [familyId, refresh]);
  const resolve = async (undo: boolean) => {
    const incident = snapshot?.state.incident;
    if (!incident) return;
    const accessToken = await getFreshAccessToken();
    if (!accessToken) throw new Error("not-signed-in");
    const next = await resolveStreakProtectionFn({ data: { accessToken, incidentId: incident.id, undo } });
    publishStreakProtection(familyId, next);
    await refresh();
  };
  const setEnabled = async (enabled: boolean) => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) throw new Error("not-signed-in");
    await setStreakProtectionFn({ data: { accessToken, enabled } });
    if (!enabled) publishStreakProtection(familyId, {});
    await refresh();
  };
  const own = snapshot?.familyId === familyId ? snapshot : null;
  return { enabled: own?.enabled ?? true, ready: Boolean(own), state: own?.state.day === liveDayKey ? own.state : {}, refresh, resolve, setEnabled };
}