/**
 * voicePricing — what the voice costs a family.
 *
 * Playback is always free: hearing "Jetzt Auto fahren." is participation, not
 * a premium generative feature. Only the one-off production of a new clip pack
 * costs fish, and only the first time an activity label is spoken.
 */
import { fixedFishFor } from "../pricing/fishRates";

/** Wallet action slug for producing the clip pack of one activity. */
export const VOICE_PACK_ACTION = "voice_clip_pack";

/** Fixed price of producing every clip for one activity label. */
export function voicePackFish(): number {
  return fixedFishFor(VOICE_PACK_ACTION, 1);
}

/** Playback never costs anything — used by the settings badge and tests. */
export function voicePlaybackFish(): number {
  return 0;
}

/**
 * Price for a batch: only labels that have no cached clips are charged.
 */
export function voiceBatchFish(input: { missingLabels: number }): number {
  const missing = Math.max(0, Math.floor(input.missingLabels));
  return missing * voicePackFish();
}
