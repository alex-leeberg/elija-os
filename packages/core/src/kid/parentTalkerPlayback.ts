/**
 * parentTalkerPlayback — decides how a child's talker sentence reaches a
 * parent device: played aloud, offered in a banner, held back (muted) or only
 * shown in the chat. Pure so every rule is testable without audio.
 *
 * It is a live feature: fresh sentences play, a few minutes late they are
 * offered, older ones stay chat-only (still replayable by hand).
 */

/** Up to this age a sentence plays by itself. */
export const PARENT_TALKER_AUTOPLAY_MS = 2 * 60_000;
/** Up to this age a sentence is still offered in a banner. */
export const PARENT_TALKER_OFFER_MS = 10 * 60_000;

export type ParentTalkerPlaybackDecision =
  | "autoplay"
  /** Sound could play but needs a tap (blocked by device, or a bit late). */
  | "banner_tap"
  /** Parent muted the talker on this device: held, play or acknowledge. */
  | "banner_held"
  | "chat_only";

export function decideParentTalkerPlayback(input: {
  ageMs: number;
  hasVoice: boolean;
  muted: boolean;
  /** The adult's own quiet hours are on now (urgent sentences still play). */
  quietHours?: boolean;
  urgent?: boolean;
  /** The embedded Kid View is open on THIS device — it already speaks. */
  sameDeviceKidView: boolean;
  demo: boolean;
  /** Already played or acknowledged on this device. */
  alreadyHandled: boolean;
  /** The device lets audio start without a fresh tap. */
  audioUnlocked: boolean;
  /** The parent view is visible (not a background tab / locked screen). */
  visible: boolean;
}): ParentTalkerPlaybackDecision {
  if (!input.hasVoice || input.demo || input.alreadyHandled || input.sameDeviceKidView) {
    return "chat_only";
  }
  if (!Number.isFinite(input.ageMs) || input.ageMs > PARENT_TALKER_OFFER_MS) return "chat_only";
  if (input.muted || (input.quietHours && !input.urgent)) return "banner_held";
  if (input.ageMs <= PARENT_TALKER_AUTOPLAY_MS && input.audioUnlocked && input.visible) {
    return "autoplay";
  }
  return "banner_tap";
}
