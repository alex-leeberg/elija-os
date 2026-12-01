/**
 * voiceState — the three states an activity's spoken lines can be in.
 *
 * The rule is deliberately tiny and pure: a label that has never been recorded
 * is "missing", a label whose recording matches the current name is "ready",
 * and a label that was renamed after recording is "stale" (the old clips exist
 * but must not be played for the new name).
 *
 * A database trigger mirrors this rule as a safety net; this function is what
 * the server and the plan tab actually reason about, and what the tests pin.
 */
export type VoiceState = "missing" | "stale" | "ready";

export function parseVoiceState(input: string | null | undefined): VoiceState {
  return input === "ready" || input === "stale" ? input : "missing";
}

function normalize(input: string | null | undefined): string {
  return (input ?? "").trim().replace(/\s+/g, " ");
}

/**
 * Next state after a save.
 *
 * @param label      the activity's current (possibly renamed) name
 * @param voiceLabel the name the existing clips were recorded for
 */
export function nextVoiceState(input: {
  label: string | null | undefined;
  voiceLabel: string | null | undefined;
}): VoiceState {
  const label = normalize(input.label);
  const recorded = normalize(input.voiceLabel);
  if (!recorded) return "missing";
  if (!label) return "missing";
  return recorded === label ? "ready" : "stale";
}

/** True when the label still needs a recording run (fresh or renamed). */
export function needsRecording(state: VoiceState): boolean {
  return state !== "ready";
}
