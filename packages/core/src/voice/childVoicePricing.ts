/**
 * childVoicePricing — what the cloned child voice costs.
 *
 * Consent, recording samples and generating the voice are free: nothing is
 * produced yet, and a family must be able to hear the result before paying.
 * Only re-recording every child sentence with the new voice costs fish, once.
 */
import { fixedFishFor } from "../pricing/fishRates";

export const CHILD_VOICE_CLONE_ACTION = "child_voice_clone_pack";

/** Fixed price for voicing all child sentences with the cloned voice. */
export function childVoicePackFish(): number {
  return fixedFishFor(CHILD_VOICE_CLONE_ACTION, 15);
}

/** Generating and previewing the voice never costs anything. */
export function childVoiceCloneFish(): number {
  return 0;
}

/** Preview playback is free, like every other playback. */
export function childVoicePreviewFish(): number {
  return 0;
}
