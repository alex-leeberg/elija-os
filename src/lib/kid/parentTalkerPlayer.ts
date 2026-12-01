/**
 * parentTalkerPlayer — plays the child's talker sentences on a PARENT device.
 *
 * Presentation only: it never writes messages, energy or plan state. It uses
 * the one shared speaker element and plays sentences strictly one after the
 * other, waiting while another line (bear, voice message) is still playing.
 * Per-device state (muted, already handled) lives in localStorage so a reload
 * or second tab never repeats a sentence.
 */
import { useSyncExternalStore } from "react";

import { cancelSpeakerOwner, enqueueElijaSpeech, playElijaSpeech, playElijaDeviceVoice, isElijaMediaUnlocked } from "@/lib/audio/elijaAudio";

const MUTED_KEY = "elija.parentTalker.muted";
const HANDLED_KEY = "elija.parentTalker.handled";
const HANDLED_KEEP_MS = 36 * 60 * 60_000;

type State = { playingId: string | null; muted: boolean };
let state: State = { playingId: null, muted: false };
let loaded = false;
const listeners = new Set<() => void>();

function emit(next: Partial<State>) {
  state = { ...state, ...next };
  for (const fn of listeners) fn();
}

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    state = { ...state, muted: window.localStorage.getItem(MUTED_KEY) === "1" };
    window.addEventListener("storage", (event) => {
      if (event.key === MUTED_KEY) emit({ muted: event.newValue === "1" });
    });
  } catch {
    /* storage unavailable: defaults apply */
  }
}

function subscribe(fn: () => void) {
  ensureLoaded();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const SERVER_STATE: State = { playingId: null, muted: false };
export function useParentTalkerState(): State {
  return useSyncExternalStore(subscribe, () => (ensureLoaded(), state), () => SERVER_STATE);
}

export function setParentTalkerMuted(next: boolean) {
  ensureLoaded();
  try {
    window.localStorage.setItem(MUTED_KEY, next ? "1" : "0");
  } catch {
    /* keeps the in-memory choice */
  }
  emit({ muted: next });
  if (next) cancelSpeakerOwner(talkerOwner);
}

function readHandled(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(HANDLED_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function isTalkerHandled(id: string): boolean {
  if (typeof window === "undefined") return true;
  return id in readHandled();
}

export function markTalkerHandled(ids: string[]) {
  if (typeof window === "undefined" || !ids.length) return;
  const now = Date.now();
  const next: Record<string, number> = {};
  for (const [id, at] of Object.entries(readHandled())) {
    if (now - at < HANDLED_KEEP_MS) next[id] = at;
  }
  for (const id of ids) next[id] = now;
  try {
    window.localStorage.setItem(HANDLED_KEY, JSON.stringify(next));
  } catch {
    /* best effort */
  }
}

export function talkerAudioUnlocked(): boolean {
  return isElijaMediaUnlocked();
}

/** True when the embedded Kid View is open on this device (it already speaks). */
export function kidViewOpenHere(): boolean {
  return typeof document !== "undefined" && document.documentElement.classList.contains("kid-parent-hidden");
}

const talkerOwner = {};

/** Queue on the same atomic speaker as the bear; recheck mute and view after loading. */
export function playTalkerSentence(
  id: string,
  resolveUrl: () => Promise<string | readonly string[] | null>,
  text: string | null = null,
): Promise<boolean> {
  const allowed = (): "allowed" | "muted" | "skipped" => {
    ensureLoaded();
    if (state.muted) return "muted";
    if (kidViewOpenHere()) return "skipped";
    return "allowed";
  };
  return enqueueElijaSpeech({
    owner: talkerOwner, kind: "talker", allowed,
    event: { kind: "talker", source: "child", trigger: "parent_player", text },
    play: async (signal) => {
      const outcome = await playElijaSpeech(signal, resolveUrl, { allowed, onStart: () => emit({ playingId: id }) });
      // No recording (or it failed to load): fall back to the device voice.
      if (outcome !== "failed" || !text?.trim() || signal.aborted || allowed() !== "allowed") return outcome;
      emit({ playingId: id });
      const locale = typeof document !== "undefined" ? document.documentElement.lang || "de" : "de";
      return playElijaDeviceVoice(signal, text, locale);
    },
  }).then((result) => { if (state.playingId === id) emit({ playingId: null }); return result === "played"; });
}
