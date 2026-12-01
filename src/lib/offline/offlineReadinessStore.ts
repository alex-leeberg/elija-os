/**
 * Browser store for the Kid View offline readiness. Producers (plan snapshot,
 * picture cache, voice warm-up) report their part; the divider line reads the
 * percentage. Last values are mirrored in localStorage so an offline reload
 * still shows what is on the device. Presentation only.
 */
import { useSyncExternalStore } from "react";
import { EMPTY_READINESS, readinessPercent, type OfflineReadiness, type ReadinessPart } from "@elija-os/core/offline/readiness";

const KEY = "elija.offline.readiness.v1";
let state: OfflineReadiness = EMPTY_READINESS;
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof localStorage === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = { ...EMPTY_READINESS, ...(JSON.parse(raw) as Partial<OfflineReadiness>) };
  } catch { /* keep empty */ }
}
function commit(next: OfflineReadiness) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* full */ }
  subs.forEach((f) => f());
}

export function reportPlanReady(ready: boolean) { load(); if (state.plan !== ready) commit({ ...state, plan: ready }); }
export function reportPictures(part: ReadinessPart) { load(); commit({ ...state, pictures: part }); }
export function reportVoice(part: ReadinessPart) { load(); commit({ ...state, voice: part }); }
export function clearOfflineReadiness() { commit(EMPTY_READINESS); }

export function useOfflinePercent(): number {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => { subs.delete(f); }; },
    () => { load(); return readinessPercent(state); },
    () => 0,
  );
}

/** navigator.onLine as a hook (false only when the device knows it is offline). */
const onlineSubs = (f: () => void) => {
  window.addEventListener("online", f);
  window.addEventListener("offline", f);
  return () => { window.removeEventListener("online", f); window.removeEventListener("offline", f); };
};
export function useIsOnline(): boolean {
  return useSyncExternalStore(onlineSubs, () => navigator.onLine !== false, () => true);
}
export function isOnlineNow(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}
