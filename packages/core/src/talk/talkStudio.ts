import { normalizeTalkWording } from "./talkWording";
import type { TalkSlotPref } from "./talkSlotPrefs";

export const TALK_STUDIO_STEPS = ["wording", "picture", "voice", "place"] as const;
export type TalkStudioStep = (typeof TALK_STUDIO_STEPS)[number];
export const TALK_SENTENCE_STARTERS = {
  de: ["Ich möchte …", "Mir ist …", "Ich brauche …", "Kann ich bitte …?", "Lass uns über … sprechen."],
  en: ["I want …", "I feel …", "I need …", "May I please …?", "Let's talk about …"],
} as const;

export function studioWordingReady(text: string, label: string): boolean {
  return normalizeTalkWording(text) !== null && label.trim().length > 0 && label.trim().length <= 80;
}

/** Existing sentences need no draft write before their batch jobs can be read. */
export function canReadStudioJobs(hasData: boolean, isNew: boolean, drafted: boolean, description: string): boolean {
  return hasData && (!isNew || drafted) && description.trim().length >= 3;
}

/** Tile copy never changes the utterance sent to the shared voice resolver. */
export function talkTileLabel(pref: Pick<TalkSlotPref, "tileLabels"> | undefined, locale: string, spokenText: string): string {
  return pref?.tileLabels?.[locale.startsWith("en") ? "en" : "de"]?.trim() || spokenText;
}

export type TalkBatchPayload = { slotKey: string; scope: "family" | "global"; description: string };
export function talkBatchPayload(value: unknown): TalkBatchPayload | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v['slotKey'] !== "string" || typeof v['description'] !== "string") return null;
  if (v['scope'] !== "family" && v['scope'] !== "global") return null;
  return { slotKey: v['slotKey'], scope: v['scope'], description: v['description'] };
}

export function resolveStudioThemePictureUrl(
  themePictures: Record<string, { familyUrl?: string | null; globalUrl?: string | null }> | null | undefined,
  draftPictures: Record<string, string> | null | undefined,
  setId: string,
): string | null {
  const picture = themePictures?.[setId];
  return picture?.familyUrl ?? picture?.globalUrl ?? draftPictures?.[setId] ?? null;
}