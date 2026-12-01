import { useCallback, useEffect, useSyncExternalStore } from "react";
import { cancelSpeakerOwner, enqueueElijaSpeech, playElijaSpeech, unlockElijaMediaChannel } from "@/lib/audio/elijaAudio";

/**
 * One voice clip plays at a time in the parent's Sprechen window. Play shows
 * a spinner until sound really starts, then Stop; stopping always rewinds,
 * because messages are at most ten seconds long.
 */
type State = { id: string | null; phase: "idle" | "loading" | "playing" };

let state: State = { id: null, phase: "idle" };
const owner = {};
let token = 0;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

export function stopClipPlayback() {
  token++;
  cancelSpeakerOwner(owner);
  if (state.phase !== "idle") set({ id: null, phase: "idle" });
}

async function start(id: string, resolveUrl: () => Promise<string | null>) {
  stopClipPlayback();
  const mine = ++token;
  unlockElijaMediaChannel();
  set({ id, phase: "loading" });
  try {
    const allowed = (): "allowed" | "muted" | "skipped" => mine !== token ? "skipped" : window.localStorage.getItem("elija.parentTalker.muted") === "1" ? "muted" : "allowed";
    await enqueueElijaSpeech({
      owner, kind: "parent_audio", allowed,
      event: { kind: "preview", source: "parent", trigger: "clip_preview", itemId: null, text: id },
      play: (signal) => playElijaSpeech(signal, resolveUrl, { allowed, onStart: () => mine === token && set({ id, phase: "playing" }) }),
    });
    if (mine === token) set({ id: null, phase: "idle" });
  } catch {
    if (mine === token) stopClipPlayback();
  }
}

export function useClipPlayback(id: string, resolveUrl: () => Promise<string | null>) {
  const snap = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
  const phase = snap.id === id ? snap.phase : "idle";
  const toggle = useCallback(() => {
    if (phase === "idle") void start(id, resolveUrl);
    else stopClipPlayback();
  }, [id, phase, resolveUrl]);
  return { phase, toggle };
}

/** Stop whatever plays when the owning surface unmounts (window closed). */
export function useStopClipsOnUnmount() {
  useEffect(() => () => stopClipPlayback(), []);
}
