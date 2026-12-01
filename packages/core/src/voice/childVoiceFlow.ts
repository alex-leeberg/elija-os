/**
 * childVoiceFlow — the path to "the voice of your child".
 *
 * Pure rules only, so the overlay never has to guess and the server can refuse
 * the same things the UI hides.
 *
 * Design decision that drives everything here: cloning takes CLANG, not words.
 * A child does not have to repeat anything — any natural speech works, and
 * several short snippets add up. So the rule is "enough seconds of clean
 * material", never "three prescribed sentences".
 *
 * Order is deliberate and non-negotiable:
 *   intro (what it is, what it costs) → consent → collect material →
 *   generate & listen (free) → paid voiceover.
 */
export type ChildVoiceStep = "intro" | "consent" | "collect" | "generate" | "voiceover" | "done";

/** Where a snippet came from. */
export type ChildVoiceSampleSource = "record" | "upload" | "repeat";

export type ChildVoiceSample = {
  /** Storage path inside the private samples bucket. */
  path: string;
  /** Length of the snippet in seconds. */
  seconds: number;
  source: ChildVoiceSampleSource;
};

/** Below this the cloning service has nothing to work with. */
export const CHILD_VOICE_MIN_SECONDS = 10;
/** From here on the result is reliably good. */
export const CHILD_VOICE_RECOMMENDED_SECONDS = 30;
/** More than this adds nothing — we say so instead of collecting forever. */
export const CHILD_VOICE_PLENTY_SECONDS = 120;
/** Hard cap of the cloning service. */
export const CHILD_VOICE_MAX_SAMPLES = 25;

export type ChildVoiceStatus = {
  /** Premium explanation acknowledged at (ISO string) or null. */
  introSeenAt: string | null;
  /** Consent given at (ISO string) or null. */
  consentAt: string | null;
  /** Collected snippets, in the order they were added. */
  samples: ChildVoiceSample[];
  /** Generated voice reference at the speech service, or null. */
  clonedVoiceId: string | null;
  /** Whether the child talker currently uses the cloned voice. */
  mode: "preset" | "cloned";
};

export function hasSeenIntro(status: ChildVoiceStatus): boolean {
  return typeof status.introSeenAt === "string" && status.introSeenAt.trim().length > 0;
}

export function hasConsent(status: ChildVoiceStatus): boolean {
  return typeof status.consentAt === "string" && status.consentAt.trim().length > 0;
}

/** Total usable material, rounded down to whole seconds. */
export function collectedSeconds(status: ChildVoiceStatus): number {
  const total = status.samples.reduce(
    (sum, sample) => sum + (Number.isFinite(sample.seconds) ? Math.max(0, sample.seconds) : 0),
    0,
  );
  return Math.floor(total);
}

/** Enough to try at all. */
export function hasEnoughMaterial(status: ChildVoiceStatus): boolean {
  return collectedSeconds(status) >= CHILD_VOICE_MIN_SECONDS;
}

/** Enough for a reliably good voice. */
export function hasRecommendedMaterial(status: ChildVoiceStatus): boolean {
  return collectedSeconds(status) >= CHILD_VOICE_RECOMMENDED_SECONDS;
}

/** Collecting more would not improve anything. */
export function hasPlentyMaterial(status: ChildVoiceStatus): boolean {
  return collectedSeconds(status) >= CHILD_VOICE_PLENTY_SECONDS;
}

export function hasVoice(status: ChildVoiceStatus): boolean {
  return typeof status.clonedVoiceId === "string" && status.clonedVoiceId.trim().length > 0;
}

/** Which step the overlay must show — exactly one is open at a time. */
export function currentStep(status: ChildVoiceStatus): ChildVoiceStep {
  if (!hasSeenIntro(status)) return "intro";
  if (!hasConsent(status)) return "consent";
  if (!hasEnoughMaterial(status)) return "collect";
  if (!hasVoice(status)) return "generate";
  if (status.mode !== "cloned") return "voiceover";
  return "done";
}

/** May a snippet be recorded or uploaded right now? */
export function canRecord(status: ChildVoiceStatus): boolean {
  return hasConsent(status) && status.samples.length < CHILD_VOICE_MAX_SAMPLES;
}

/** May the voice be generated (or generated again) right now? */
export function canGenerate(status: ChildVoiceStatus): boolean {
  return hasConsent(status) && hasEnoughMaterial(status);
}

/** May the sentences be recorded with the cloned voice (this costs fish)? */
export function canVoiceover(status: ChildVoiceStatus): boolean {
  return hasVoice(status) && hasConsent(status);
}

/**
 * Adding material invalidates a generated voice: the parent must hear the new
 * result before it keeps speaking for the child.
 */
export function afterMaterialChange(status: ChildVoiceStatus): ChildVoiceStatus {
  return { ...status, clonedVoiceId: null, mode: "preset" };
}

/** "Start over": all material and the voice go away, consent stays. */
export function afterRerecord(status: ChildVoiceStatus): ChildVoiceStatus {
  return { ...status, samples: [], clonedVoiceId: null, mode: "preset" };
}

/** Deleting the voice returns the family to the curated preset voices. */
export function afterDelete(): ChildVoiceStatus {
  return { introSeenAt: null, consentAt: null, samples: [], clonedVoiceId: null, mode: "preset" };
}

/** Progress for the overlay header: 1..5. */
export function stepIndex(step: ChildVoiceStep): number {
  switch (step) {
    case "intro":
      return 1;
    case "consent":
      return 2;
    case "collect":
      return 3;
    case "generate":
      return 4;
    default:
      return 5;
  }
}

export const CHILD_VOICE_STEP_TOTAL = 5;
