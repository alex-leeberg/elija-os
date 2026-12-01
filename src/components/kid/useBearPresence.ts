import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BEAR_PRESENCE_STORAGE_KEY, DEFAULT_BEAR_PRESENCE, parseBearPresence, type BearPresenceMode } from "@elija-os/core/kid/bearPresence";
import { useLiveState } from "@/lib/live/liveStateContext";
import { saveKidViewDisplaySettingsRpc } from "@/lib/live/liveStateRpc.functions";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { publishKidSettingsChanged } from "@/lib/live/kidSettingsChangeBus";

/**
 * Family-wide choice how the bear appears while he speaks. The family setting
 * wins (set from Live or Settings); localStorage only mirrors it so an offline
 * tablet keeps the last known choice.
 */
export function useBearPresence() {
  const { liveKidViewSettings, refresh, familyId } = useLiveState();
  const save = useServerFn(saveKidViewDisplaySettingsRpc);
  const [mode, setMode] = useState<BearPresenceMode>(DEFAULT_BEAR_PRESENCE);
  useEffect(() => {
    try { setMode(parseBearPresence(window.localStorage.getItem(BEAR_PRESENCE_STORAGE_KEY))); } catch { /* private mode */ }
  }, []);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === BEAR_PRESENCE_STORAGE_KEY) setMode(parseBearPresence(e.newValue)); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const remote = liveKidViewSettings?.bearPresence;
  useEffect(() => {
    if (!remote) return;
    setMode(remote);
    try { window.localStorage.setItem(BEAR_PRESENCE_STORAGE_KEY, remote); } catch { /* private mode */ }
  }, [remote]);
  const update = useCallback(async (next: BearPresenceMode) => {
    const prev = mode;
    setMode(next);
    try { window.localStorage.setItem(BEAR_PRESENCE_STORAGE_KEY, next); } catch { /* private mode */ }
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      await save({ data: { accessToken, bearPresence: next } });
      void publishKidSettingsChanged(familyId, { bearPresence: next });
      await refresh();
    } catch (err) {
      setMode(prev);
      throw err;
    }
  }, [mode, refresh, save, familyId]);
  return { mode, setMode: update };
}
