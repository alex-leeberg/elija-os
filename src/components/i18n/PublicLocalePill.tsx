/**
 * Language affordance for PUBLIC pages (science hub, landing, login).
 *
 * Two jobs in one small component:
 *
 * 1. `PublicLocalePill` — floating hint pill. On a non-German device it offers a
 *    one-tap switch; accepting also pushes `?lang=` into the URL so the next
 *    server render (and every share of that link) is in the chosen language.
 * 2. `PublicLocaleSync` — silent corrector. Public routes are server-rendered in
 *    German unless `?lang=` says otherwise, so a parent who explicitly chose
 *    English would otherwise get German HTML and German page metadata. If the
 *    stored choice disagrees with the served language the page is re-requested
 *    with the right `?lang=`; if the URL itself carries a language, the client
 *    chrome simply adopts it so one page never mixes both.
 *
 * Reloads use a real document request instead of a client navigation on purpose:
 * only a fresh server render can fix the SSR'd content AND the `head()` meta.
 */
import { useEffect } from "react";

import { LocaleHintPill } from "@/components/i18n/LocaleHintPill";
import {
  adoptSearchLocale,
  alignClientToServerLocale,
  applyLocaleChoice,
  localeSearchCorrection,
  readLocaleChoice,
} from "@/lib/i18n/localeHint";
import i18n, { setLocale, type SupportedLocale } from "@/i18n";

export function reloadWithLang(locale: SupportedLocale, replace: boolean) {
  const url = new URL(window.location.href);
  if (url.searchParams.get("lang") === locale) return;
  url.searchParams.set("lang", locale);
  if (replace) window.location.replace(url.toString());
  else window.location.assign(url.toString());
}

export function PublicLocalePill({ syncSearch = true }: { syncSearch?: boolean }) {
  return (
    <div className="pointer-events-none fixed right-3 top-3 z-50 flex justify-end">
      <div className="pointer-events-auto">
        <LocaleHintPill
          variant="inline"
          // Real pages keep the pill for good: switching once must never be a
          // one-way street with no way back.
          persistent
          onAccepted={(locale) => {
            if (syncSearch) reloadWithLang(locale, false);
          }}
        />
      </div>
    </div>
  );
}

export function PublicLocaleSync({ serverLocale }: { serverLocale: string }) {
  // This runs during hydration before effects, so shared English URLs do not
  // retain the German root-shell language marker until the next i18n event.
  if (typeof document !== "undefined") document.documentElement.lang = serverLocale;
  useEffect(() => {
    const wanted = localeSearchCorrection({
      serverLocale,
      explicitChoice: readLocaleChoice(),
    });
    if (wanted) {
      // Keep the UI chrome in step even before the new HTML arrives.
      applyLocaleChoice(wanted);
      reloadWithLang(wanted, true);
      return;
    }
    // A shared `?lang=` link decides this view: adopt it for the chrome too,
    // without writing an explicit choice for the device.
    const searchLang = new URL(window.location.href).searchParams.get("lang");
    const fromSearch = adoptSearchLocale({
      searchLang,
      activeLocale: i18n.language,
    });
    if (fromSearch) {
      setLocale(fromSearch, { persist: false });
      return;
    }
    // Nothing explicit anywhere: the served language wins, so buttons and footer
    // can never stay English on a German page.
    const aligned = alignClientToServerLocale({
      serverLocale,
      searchLang,
      explicitChoice: readLocaleChoice(),
      activeLocale: i18n.language,
    });
    if (aligned) setLocale(aligned, { persist: false });
  }, [serverLocale]);

  return null;
}
