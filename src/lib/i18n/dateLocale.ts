/**
 * dateLocale.ts — maps the active i18next language onto a date-fns locale so
 * formatted weekdays/months follow the UI language (German by default).
 */
import { de, enUS } from "date-fns/locale";
type Locale = typeof de;

export function dateLocaleFor(language: string | undefined): Locale {
  return (language ?? "de").toLowerCase().startsWith("de") ? de : enUS;
}
