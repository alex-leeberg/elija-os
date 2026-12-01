/**
 * clipKey — stable cache identity for one spoken line.
 *
 * The same sentence, in the same locale, with the same voice must always land
 * on the same storage path so we generate it exactly once, per family. The key
 * is content-addressed, so renaming an activity produces a new clip and the
 * old one simply stops being requested.
 */
import type { VoiceLocale, VoiceSpeaker } from "./utterance";

/** FNV-1a — tiny, dependency-free, stable across runtimes. */
export function textHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(7, "0");
}

export function normalizeSpokenText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export type ClipIdentity = {
  locale: VoiceLocale;
  speaker: VoiceSpeaker;
  voiceId: string;
  text: string;
};

/** Short, deterministic id used as the DB `phrase_key`. */
export function clipKey(id: ClipIdentity): string {
  const text = normalizeSpokenText(id.text).toLowerCase();
  return `${id.speaker}:${id.locale}:${id.voiceId}:${textHash(text)}`;
}

/** Storage object path for a clip inside the private `voice-clips` bucket. */
export function clipStoragePath(familyId: string, id: ClipIdentity): string {
  const text = normalizeSpokenText(id.text).toLowerCase();
  return `${familyId}/${id.speaker}/${id.locale}/${id.voiceId}/${textHash(text)}.mp3`;
}
