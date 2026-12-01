/**
 * speechQueue — the timing rules for the bear's voice.
 *
 * Pure decisions only, so they can be tested without audio:
 *   - a completion line waits 1s after the "done" sound,
 *   - a "now" line waits 3s after the previous line ended,
 *   - a running line is NEVER interrupted; extra taps are dropped,
 *   - after a line there is a short quiet time before the same tap repeats.
 */

/** Pause between the completion sound and "X ist fertig." */
export const DONE_DELAY_MS = 1_000;
/** Pause after the last sentence before announcing the new active card. */
export const NEXT_ANNOUNCE_DELAY_MS = 3_000;
/** Short breath between "… ist fertig." and the question that follows. */
export const ASK_DELAY_MS = 400;
/** Quiet time after a line before the child can trigger the same one again. */
export const TAP_COOLDOWN_MS = 2_000;

export type SpeechState = {
  /** Timestamp (ms) when the currently playing line will finish, or null. */
  speakingUntil: number | null;
  /** Timestamp (ms) when the last line finished, or null. */
  lastEndedAt: number | null;
};

export const IDLE_SPEECH_STATE: SpeechState = { speakingUntil: null, lastEndedAt: null };

export type SpeechTrigger = "done" | "announce" | "tap" | "talker" | "childTap" | "ask";

export type SpeechDecision =
  | { play: true; delayMs: number; interrupt?: boolean }
  | { play: false; reason: "busy" | "cooldown" };

/**
 * Should this trigger speak, and after how long?
 *
 * `childTap` is the child pressing a picture in the talker: it ALWAYS wins.
 * A running announcement is cut off, there is no cooldown and no queue — the
 * child's own voice is never made to wait for the bear.
 *
 * `talker` and `done` are consequences of a physical action the child just
 * performed, so they are queued behind the current line rather than dropped —
 * but they never cut it off.
 */
export function decideSpeech(
  trigger: SpeechTrigger,
  state: SpeechState,
  now: number,
): SpeechDecision {
  if (trigger === "childTap") return { play: true, delayMs: 0, interrupt: true };

  const busy = state.speakingUntil !== null && state.speakingUntil > now;

  if (busy) {
    if (trigger === "tap") return { play: false, reason: "busy" };
    // Queue behind the running line, keeping the trigger's own pause.
    const wait = Math.max(0, (state.speakingUntil ?? now) - now);
    return { play: true, delayMs: wait + baseDelay(trigger) };
  }

  if (trigger === "tap") {
    const since = state.lastEndedAt === null ? Infinity : now - state.lastEndedAt;
    if (since < TAP_COOLDOWN_MS) return { play: false, reason: "cooldown" };
    return { play: true, delayMs: 0 };
  }

  if (trigger === "announce") {
    // Nothing spoken yet (fresh screen) still gets the calm full pause.
    if (state.lastEndedAt === null) return { play: true, delayMs: NEXT_ANNOUNCE_DELAY_MS };
    const since = now - state.lastEndedAt;
    return { play: true, delayMs: Math.max(0, NEXT_ANNOUNCE_DELAY_MS - since) };
  }

  return { play: true, delayMs: baseDelay(trigger) };
}


function baseDelay(trigger: SpeechTrigger): number {
  if (trigger === "done") return DONE_DELAY_MS;
  if (trigger === "announce") return NEXT_ANNOUNCE_DELAY_MS;
  if (trigger === "ask") return ASK_DELAY_MS;
  return 0;
}

/** Bookkeeping after a line was scheduled: when will it be over? */
export function markSpeaking(
  state: SpeechState,
  startAt: number,
  durationMs: number,
): SpeechState {
  const end = startAt + Math.max(0, durationMs);
  return { speakingUntil: end, lastEndedAt: state.lastEndedAt };
}

/** Bookkeeping after a line finished playing. */
export function markFinished(state: SpeechState, endedAt: number): SpeechState {
  return { speakingUntil: null, lastEndedAt: endedAt };
}

/**
 * Rough spoken length of a sentence, used when the real audio duration is not
 * known yet (offline fallback, prefetch miss). ~2.6 words per second plus a
 * small tail so two queued lines never overlap.
 */
export function estimateSpeechMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.round(600 + (words / 2.6) * 1_000);
}
