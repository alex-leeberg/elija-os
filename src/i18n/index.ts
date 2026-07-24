import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";

import enCommon from "./resources/en/common.json";
import enNav from "./resources/en/nav.json";
import enSettings from "./resources/en/settings.json";
import enPlanner from "./resources/en/planner.json";
import enLive from "./resources/en/live.json";
import enHistory from "./resources/en/history.json";
import enSymbols from "./resources/en/symbols.json";
import enBrainboard from "./resources/en/brainboard.json";
import deCommon from "./resources/de/common.json";
import deNav from "./resources/de/nav.json";
import deSettings from "./resources/de/settings.json";
import dePlanner from "./resources/de/planner.json";
import deLive from "./resources/de/live.json";
import deHistory from "./resources/de/history.json";
import deSymbols from "./resources/de/symbols.json";
import deBrainboard from "./resources/de/brainboard.json";

export const SUPPORTED_LOCALES = ["en", "de"] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const LOCALE_STORAGE_KEY = "lovable.locale";

const resources = {
  en: { common: enCommon, nav: enNav, settings: enSettings, planner: enPlanner, live: enLive, history: enHistory, symbols: enSymbols, brainboard: enBrainboard },
  de: { common: deCommon, nav: deNav, settings: deSettings, planner: dePlanner, live: deLive, history: deHistory, symbols: deSymbols, brainboard: deBrainboard },
} as const;

if (!i18n.isInitialized) {
  void i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      resources,
      fallbackLng: "en",
      supportedLngs: [...SUPPORTED_LOCALES],
      ns: ["common", "nav", "settings", "planner", "live", "history", "symbols", "brainboard"],
      defaultNS: "common",
      interpolation: { escapeValue: false },
      detection: {
        order: ["localStorage", "navigator"],
        lookupLocalStorage: LOCALE_STORAGE_KEY,
        caches: ["localStorage"],
      },
      react: { useSuspense: false },
    });
}

export function setLocale(locale: SupportedLocale) {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      /* noop */
    }
  }
  void i18n.changeLanguage(locale);
}

export default i18n;
