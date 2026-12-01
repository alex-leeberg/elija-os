/**
 * The bear has exactly one voice per language, so a child never meets a new
 * bear within a language. German keeps George; English uses Brian.
 */
export const BEAR_VOICE_BY_LOCALE = {
  de: "JBFqnCBsd6RMkjVDRZzb", // George
  en: "nPczCjzI2devNBz1zQrb", // Brian
} as const;

export function bearVoiceFor(locale: string | null | undefined): string {
  return locale === "en" ? BEAR_VOICE_BY_LOCALE.en : BEAR_VOICE_BY_LOCALE.de;
}
