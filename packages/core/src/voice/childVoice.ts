/**
 * Which recorded voice the child speaks with in a language.
 * German: the family's preset or the child's own (cloned) voice.
 * Every other language: only the child's own voice — no presets per language,
 * so credits do not grow with each new language. `null` = no recording;
 * the device voice reads the sentence aloud instead.
 */
export function childVoiceFor(
  locale: string | null | undefined,
  s: { mode: "preset" | "cloned"; clonedVoiceId: string | null; presetVoiceId: string },
): string | null {
  const own = s.mode === "cloned" && s.clonedVoiceId ? s.clonedVoiceId : null;
  if (!locale || locale === "de") return own ?? s.presetVoiceId;
  return own ?? (s.clonedVoiceId || null);
}
