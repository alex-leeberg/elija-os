/**
 * voiceRecordRetry — the retry/state decision for recording one activity's
 * spoken name, kept pure so it is testable without touching TTS.
 *
 * Why it exists: a single flaky TTS call used to leave an activity silent
 * forever and the parent got no explanation. One automatic second attempt
 * fixes the common case; the final failure must land on "missing" (the state
 * the repair button reacts to), never on "stale".
 */

export const VOICE_RECORD_MAX_ATTEMPTS = 2;
/** Short breather between the two attempts (ms). */
export const VOICE_RECORD_RETRY_DELAY_MS = 400;

export function shouldRetryVoiceRecording(
  attempt: number,
  maxAttempts: number = VOICE_RECORD_MAX_ATTEMPTS,
): boolean {
  return attempt < maxAttempts;
}

/** The state written to `activity_concepts.voice_state` after every attempt failed. */
export function voiceRecordFailureState(): "missing" {
  return "missing";
}
