import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";

import { DEFAULT_CHILD_NAME } from "@elija-os/core/tenant/childName";

import enCommon from "./resources/en/common.json";
import enNav from "./resources/en/nav.json";
import enSettings from "./resources/en/settings.json";
import enPlanner from "./resources/en/planner.json";
import enLive from "./resources/en/live.json";
import enHistory from "./resources/en/history.json";
import enSymbols from "./resources/en/symbols.json";
import enBrainboard from "./resources/en/brainboard.json";
import enSecurity from "./resources/en/security.json";
import enSupport from "./resources/en/support.json";
import enDemo from "./resources/en/demo.json";
import enCms from "./resources/en/cms.json";
import enBilling from "./resources/en/billing.json";
import enAuth from "./resources/en/auth.json";
import enScience from "./resources/en/science.json";
import enOnboarding from "./resources/en/onboarding.json";
import enFeatures from "./resources/en/features.json";
import enLanding from "./resources/en/landing.json";
import deCommon from "./resources/de/common.json";
import deNav from "./resources/de/nav.json";
import deSettings from "./resources/de/settings.json";
import dePlanner from "./resources/de/planner.json";
import deLive from "./resources/de/live.json";
import deHistory from "./resources/de/history.json";
import deSymbols from "./resources/de/symbols.json";
import deBrainboard from "./resources/de/brainboard.json";
import deSecurity from "./resources/de/security.json";
import deSupport from "./resources/de/support.json";
import deDemo from "./resources/de/demo.json";
import deCms from "./resources/de/cms.json";
import deBilling from "./resources/de/billing.json";
import deAuth from "./resources/de/auth.json";
import deScience from "./resources/de/science.json";
import deOnboarding from "./resources/de/onboarding.json";
import deFeatures from "./resources/de/features.json";
import deLanding from "./resources/de/landing.json";

export const SUPPORTED_LOCALES = ["en", "de"] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

/** German-speaking launch market: `de` is the default and the fallback. */
export const DEFAULT_LOCALE: SupportedLocale = "de";

export const LOCALE_STORAGE_KEY = "lovable.locale";

const resources = {
  en: { common: enCommon, nav: enNav, settings: enSettings, planner: enPlanner, live: enLive, history: enHistory, symbols: enSymbols, brainboard: enBrainboard, security: enSecurity, support: enSupport, demo: enDemo, cms: enCms, billing: enBilling, auth: enAuth, science: enScience, onboarding: enOnboarding, features: enFeatures, landing: enLanding },
  de: { common: deCommon, nav: deNav, settings: deSettings, planner: dePlanner, live: deLive, history: deHistory, symbols: deSymbols, brainboard: deBrainboard, security: deSecurity, support: deSupport, demo: deDemo, cms: deCms, billing: deBilling, auth: deAuth, science: deScience, onboarding: deOnboarding, features: deFeatures, landing: deLanding },
} as const;

if (!i18n.isInitialized) {
  void i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      resources,
      // German-first launch market: `de` is the absolute default AND fallback.
      fallbackLng: DEFAULT_LOCALE,
      lng: DEFAULT_LOCALE,
      supportedLngs: [...SUPPORTED_LOCALES],
      // `de-DE` / `en-GB` must resolve onto `de` / `en` instead of falling
      // through to the fallback language.
      nonExplicitSupportedLngs: true,
      load: "languageOnly",
      ns: ["common", "nav", "settings", "planner", "live", "history", "symbols", "brainboard", "security", "support", "demo", "cms", "billing", "auth", "science", "onboarding", "features", "landing"],
      defaultNS: "common",
      interpolation: {
        escapeValue: false,
        // Overwritten with the tenant's real child name by `ChildNameBridge`.
        // Present here so strings render sanely before the profile loads.
        defaultVariables: {
          childName: DEFAULT_CHILD_NAME,
          childFullName: DEFAULT_CHILD_NAME,
          childNamePossessive: `${DEFAULT_CHILD_NAME}s`,
        },
      },
      detection: {
        // `navigator` is deliberately NOT in the order: everyone starts in
        // German, and only an explicit choice in settings overrides it.
        order: ["localStorage"],
        lookupLocalStorage: LOCALE_STORAGE_KEY,
        // No `caches`: i18next must never write back a language it merely
        // adopted for one view (a `?lang=en` link, a profile row). Only an
        // explicit choice persists — see `applyLocaleChoice`.
        caches: [],
      },
      react: { useSuspense: false },
    });
} else if (import.meta.hot) {
  // Vite keeps the singleton alive when JSON copy changes; refresh built-ins
  // before the root loader re-applies the current editorial overrides.
  for (const locale of SUPPORTED_LOCALES) {
    for (const [namespace, bundle] of Object.entries(resources[locale])) {
      i18n.addResourceBundle(locale, namespace, bundle, true, true);
    }
  }
}

/**
 * Switch the running language.
 *
 * `persist` defaults to true for a real user choice. Pass `{ persist: false }`
 * when the language is only adopted for this view (shared `?lang=` link, profile
 * row, server-rendered locale) — otherwise a one-off English page would stick
 * forever and later German pages would show English buttons.
 */
export function setLocale(locale: SupportedLocale, options?: { persist?: boolean }) {
  if (typeof window !== "undefined" && options?.persist !== false) {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      /* noop */
    }
  }
  void i18n.changeLanguage(locale);
}

/** Push reminders run in the service worker: hand it the chosen language. */
if (typeof window !== "undefined" && "caches" in window) {
  const mirror = (lng: string) => {
    void caches
      .open("elija-prefs")
      .then((c) => c.put("/__elija-locale", new Response((lng || "de").slice(0, 2))))
      .catch(() => undefined);
  };
  i18n.on("languageChanged", mirror);
}

export default i18n;
