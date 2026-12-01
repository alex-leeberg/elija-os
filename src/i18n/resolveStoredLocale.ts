/**
 * Pure resolution of "which language should the app run in" for a signed-in
 * profile. A profile row with no stored locale means the parent never chose —
 * German (the launch-market default) must win, and the stored value must never
 * be allowed to silently flip a live choice back to English.
 */
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "./index";

export function resolveStoredLocale(
  stored: string | null | undefined,
  current?: string | null,
): SupportedLocale {
  const norm = (value: string | null | undefined): SupportedLocale | null => {
    const v = value?.trim().toLowerCase().split("-")[0] ?? "";
    return (SUPPORTED_LOCALES as readonly string[]).includes(v) ? (v as SupportedLocale) : null;
  };
  return norm(stored) ?? norm(current) ?? DEFAULT_LOCALE;
}
