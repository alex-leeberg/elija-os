/**
 * talkPlayback.ts — how long the child SEES that a sentence is being spoken.
 *
 * Tapping a sentence used to close the speaking screen at once, so the child
 * lost the connection between "I tapped this picture" and "this sentence came
 * out". The tapped tile therefore stays highlighted for a moment before the
 * screen closes — long enough to notice, short enough to never feel like
 * waiting, and never a reward animation.
 */

/** The highlight is visible at least this long, even for a very short line. */
export const TALK_SPEAKING_MIN_MS = 900;

/** Hard ceiling, so a stuck playback never keeps the screen hostage. */
export const TALK_SPEAKING_MAX_MS = 4000;

/**
 * Emergency exit: if the voice has not answered by then, the child gets the
 * screen back. Without this a broken connection freezes the speaking surface —
 * highlighted tile, every other tile dimmed, nothing closes.
 */
export const TALK_SPEAKING_TIMEOUT_MS = 6000;

/** What actually happened when the child tapped a sentence. */
export type TalkSpeakOutcome = "spoken" | "failed";

/**
 * How long the highlight stays after the speaking call resolved.
 * `elapsedMs` is the time the call itself took.
 */
export function talkSpeakingHoldMs(elapsedMs: number, reducedMotion = false): number {
  const min = reducedMotion ? Math.round(TALK_SPEAKING_MIN_MS * 0.6) : TALK_SPEAKING_MIN_MS;
  const remaining = min - Math.max(0, elapsedMs);
  if (remaining <= 0) return 0;
  return Math.min(remaining, TALK_SPEAKING_MAX_MS);
}

/**
 * Runs the speaking call against the emergency exit. It never rejects: a
 * failure or a hang is an outcome the screen can show, not a crash.
 *
 * A call that resolves to `false` counts as failed too: that is how the voice
 * says "there was no sound for this sentence" — the tile then invites another
 * tap instead of silently pretending it spoke.
 */
export async function runTalkSpeak(
  run: () => void | boolean | Promise<void | boolean>,
  timeoutMs: number = TALK_SPEAKING_TIMEOUT_MS,
): Promise<TalkSpeakOutcome> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const outcome = await Promise.race<TalkSpeakOutcome>([
      (async () => {
        const result = await run();
        return result === false ? ("failed" as const) : ("spoken" as const);
      })(),
      new Promise<TalkSpeakOutcome>((resolve) => {
        timer = setTimeout(() => resolve("failed"), Math.max(0, timeoutMs));
      }),
    ]);
    return outcome;
  } catch {
    return "failed";
  } finally {
    if (timer) clearTimeout(timer);
  }
}



/** What the tapped tile shows: a spinner until sound really starts, then the green speaking state. */
export type TalkTileVisual = "idle" | "loading" | "speaking";
export function talkTileVisual(tapped: boolean, soundPlaying: boolean): TalkTileVisual {
  if (!tapped) return "idle";
  return soundPlaying ? "speaking" : "loading";
}

/** After this long without the child's recorded voice, the device voice speaks. */
export const TALK_SERVER_FALLBACK_MS = 3000;

/**
 * Waits for `promise` at most `ms`. Resolves `{ timedOut: true }` when the
 * server is too slow (the promise keeps running, so parents still get the
 * message), `{ timedOut: false, value }` otherwise. Rejections pass through.
 */
export function raceVoiceTimeout<T>(
  promise: Promise<T>,
  ms: number,
): Promise<{ timedOut: true } | { timedOut: false; value: T }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve({ timedOut: true }), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve({ timedOut: false, value }); },
      (err) => { clearTimeout(timer); reject(err); },
    );
  });
}
