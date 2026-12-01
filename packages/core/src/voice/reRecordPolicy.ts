/**
 * Pure rules for manual voice re-recording, Fair-Use daily limits,
 * pronunciation overrides, and extensible activity sentence templates.
 */
import { isProtectedFamily } from "../billing/protectedFamilies";
import { normalizeSpokenText } from "./clipKey";
import { buildSentence, type UtteranceKind, type VoiceLocale, type VoiceSpeaker } from "./utterance";

/** Daily cap of manual re-recordings per non-founder family (Berlin day). */
export const DAILY_RERECORD_LIMIT = 10;

export type FairUseStatus = {
  usedToday: number;
  limit: number | null;
  remaining: number | null;
  unlimited: boolean;
  allowed: boolean;
};

/**
 * Evaluate whether a family may trigger another manual re-recording today.
 * Founder & protected families are exempt (unlimited) so Alex can tune clips freely.
 */
export function evaluateReRecordFairUse(input: {
  familyId: string;
  isFounder: boolean;
  usedToday: number;
}): FairUseStatus {
  const used = Math.max(0, Math.floor(input.usedToday));
  const unlimited = Boolean(input.isFounder) || isProtectedFamily(input.familyId);
  if (unlimited) {
    return { usedToday: used, limit: null, remaining: null, unlimited: true, allowed: true };
  }
  const remaining = Math.max(0, DAILY_RERECORD_LIMIT - used);
  return {
    usedToday: used,
    limit: DAILY_RERECORD_LIMIT,
    remaining,
    unlimited: false,
    allowed: remaining > 0,
  };
}

/**
 * Extensible registry of full-sentence activity templates recorded per activity.
 * Adding future categories (e.g. "talk_about": "Lass uns über X sprechen.")
 * only requires appending an entry here.
 */
export type ActivitySentenceTemplateId = "want" | "now";

export type ReRecordTarget = "both" | "child" | "bear";

/** Bear announcement kinds re-recorded together so daily playback uses the new pronunciation everywhere. */
export const BEAR_RERECORD_KINDS: readonly UtteranceKind[] = ["now", "next", "later", "done"] as const;

export type ActivitySentenceTemplate = {
  id: ActivitySentenceTemplateId;
  kind: UtteranceKind;
  speaker: VoiceSpeaker;
};

export const ACTIVITY_SENTENCE_TEMPLATES: readonly ActivitySentenceTemplate[] = [
  { id: "want", kind: "want", speaker: "child" },
  { id: "now", kind: "now", speaker: "bear" },
] as const;

/** Filter clip requests to only the speaker(s) selected by the parent. */
export function filterRequestsByTarget<T extends { speaker: VoiceSpeaker }>(
  requests: readonly T[],
  target: ReRecordTarget,
): T[] {
  if (target === "both") return [...requests];
  return requests.filter((r) => r.speaker === target);
}

/** Deterministic backup storage path for a clip before manual overwrite. */
export function backupPathForClip(storagePath: string): string {
  return `backups/${storagePath.replace(/^\/+/, "")}`;
}

/**
 * Build the TTS text sent to ElevenLabs when a parent supplies an optional
 * pronunciation override (e.g. "Auto staub-saugen" or "Lego bauen!"), while
 * keeping the cache key anchored on the real activity label.
 */
export function resolvePronunciationTtsText(input: {
  realLabel: string;
  pronunciationOverride?: string | null;
  templateKind: UtteranceKind | "label";
  locale: VoiceLocale;
}): { cacheText: string; ttsText: string } | null {
  const cleanReal = normalizeSpokenText(input.realLabel).replace(/[.!?]+$/g, "").trim();
  if (!cleanReal) return null;
  const rawOverride = normalizeSpokenText(input.pronunciationOverride ?? "").trim();
  const effectiveSpoken = rawOverride || cleanReal;

  if (input.templateKind === "label") {
    return { cacheText: cleanReal, ttsText: effectiveSpoken };
  }

  const cacheSentence = buildSentence(input.templateKind, cleanReal, input.locale);
  if (!cacheSentence) return null;
  const ttsSentence = rawOverride
    ? buildSentence(input.templateKind, rawOverride.replace(/[.!?]+$/g, "").trim(), input.locale) ?? rawOverride
    : cacheSentence;
  return { cacheText: cacheSentence, ttsText: ttsSentence };
}

/**
 * Cockpit preview priority: prefer the full child "Ich möchte [Aktivität]."
 * sentence over bare label snippets so parents hear the real Talker phrase.
 */
export function pickCockpitPreviewPath(candidates: {
  wantPath?: string | null;
  childLabelPath?: string | null;
  bearLabelPath?: string | null;
  nowPath?: string | null;
}): string | null {
  return (
    candidates.wantPath ||
    candidates.nowPath ||
    candidates.childLabelPath ||
    candidates.bearLabelPath ||
    null
  );
}