/**
 * parentButton — the child's own button in the control rail.
 *
 * It used to be hard-wired to "Ich möchte zu Mama oder Papa." with a two-person
 * icon. Not every child has a mum and a dad, and not every family wants that
 * sentence, so both the wording and the icon are family settings now.
 *
 * The rule stays closed: the sentence is stored by the parents and only ever
 * SPOKEN. Nothing is generated, rewritten or interpreted, and delivery keeps
 * using the one phrase id `people.wantParent`, so no new free-text door opens.
 */
import { talkPhraseText } from "./talkUtterance";

import type { VoiceLocale } from "../voice/utterance";

/** Long enough for a real sentence, short enough to stay speakable. */
export const PARENT_BUTTON_MAX_LENGTH = 120;

/** Fallback icon: the two-person glyph the button always had. */
export const DEFAULT_PARENT_BUTTON_ICON = "users";

export type ParentButtonSettings = {
  enabled: boolean;
  text: string | null | undefined;
  icon: string | null | undefined;
};

export type ResolvedParentButton = {
  /** False ⇒ the control is a parent-only door; a child tap says nothing. */
  enabled: boolean;
  /** Exactly what the child hears. Never empty when `enabled` is true. */
  spokenText: string;
  /** Lucide icon name for the rail. */
  icon: string;
  /** True when the family kept the built-in sentence. */
  isDefaultText: boolean;
};

export function defaultParentButtonText(locale: VoiceLocale): string {
  return talkPhraseText("people.wantParent", locale) ?? "";
}

function cleanText(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim().slice(0, PARENT_BUTTON_MAX_LENGTH);
}

function cleanIcon(icon: string | null | undefined): string {
  const value = (icon ?? "").trim().toLowerCase();
  if (!value) return DEFAULT_PARENT_BUTTON_ICON;
  // Lucide names are kebab-case; anything else falls back rather than breaking
  // the child's rail with a missing glyph.
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) ? value : DEFAULT_PARENT_BUTTON_ICON;
}

export function resolveParentButton(
  settings: ParentButtonSettings | null | undefined,
  locale: VoiceLocale,
): ResolvedParentButton {
  const fallback = defaultParentButtonText(locale);
  const custom = cleanText(settings?.text);
  return {
    enabled: settings?.enabled !== false,
    spokenText: custom || fallback,
    icon: cleanIcon(settings?.icon),
    isDefaultText: custom.length === 0,
  };
}

/** Server-side guard for the stored value: trimmed, capped, `null` when empty. */
export function normalizeParentButtonText(text: string | null | undefined): string | null {
  const value = cleanText(text);
  return value.length > 0 ? value : null;
}

export function normalizeParentButtonIcon(icon: string | null | undefined): string | null {
  const value = (icon ?? "").trim();
  if (!value) return null;
  return cleanIcon(value);
}
