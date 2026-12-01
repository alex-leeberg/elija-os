import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { supabase } from "@/integrations/supabase/client";
import { setLocale, SUPPORTED_LOCALES, type SupportedLocale } from "@/i18n";
import { LocaleFlag, LOCALE_NATIVE_NAME } from "@/components/i18n/LocaleFlag";
import {
  applyLocaleChoice,
  normalizeLocale,
  pickEffectiveLocale,
  readLocaleChoice,
} from "@/lib/i18n/localeHint";
import { getMyLocale, updateMyLocale } from "@/server/userLocale.functions";
import { cn } from "@/lib/utils";


export function LocaleToggleSection({
  onSelected,
}: {
  /** Public pages use this to re-request the page with `?lang=`, so the
   *  server-rendered copy and the metadata follow the new choice. */
  onSelected?: (locale: SupportedLocale) => void;
} = {}) {
  const { t, i18n } = useTranslation(["common"]);
  const getLocale = useServerFn(getMyLocale);
  const updateLocale = useServerFn(updateMyLocale);
  const [current, setCurrent] = useState<SupportedLocale>(() =>
    pickEffectiveLocale({ current: i18n.language }),
  );
  const [pending, setPending] = useState<SupportedLocale | null>(null);

  // Hydrate from the server profile once on mount. An explicit choice on this
  // device always wins — the public sandbox is reset regularly and must never
  // be able to flip a language the parent picked here.
  useEffect(() => {
    let active = true;
    const explicit = readLocaleChoice();
    if (explicit) {
      setCurrent(explicit);
      setLocale(explicit);
      return;
    }
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) return;
        const res = await getLocale({ data: { accessToken } });
        if (!active) return;
        const locale = normalizeLocale(res.locale);
        if (!locale) return;
        setCurrent(locale);
        // Profile value, not a device choice: apply without persisting.
        setLocale(locale, { persist: false });
      } catch {
        /* noop */
      }
    })();
    return () => {
      active = false;
    };
  }, [getLocale]);

  async function handleSelect(locale: SupportedLocale) {
    if (locale === current || pending) return;
    setPending(locale);
    setCurrent(locale);
    // One writer for both storage keys + i18next, so they can never drift.
    applyLocaleChoice(locale);
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (accessToken) {
        await updateLocale({ data: { accessToken, locale } });
      }
    } catch {
      /* noop */
    } finally {
      setPending(null);
    }
    onSelected?.(locale);
  }

  const translatedName: Record<SupportedLocale, string> = {
    de: t("common:german"),
    en: t("common:english"),
  };

  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label={t("common:language")} className="overflow-hidden rounded-2xl border border-border bg-background/60">
        {SUPPORTED_LOCALES.map((locale, index) => {
          const active = current === locale;
          const native = LOCALE_NATIVE_NAME[locale];
          const translated = translatedName[locale];
          return (
            <button
              key={locale}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => handleSelect(locale)}
              disabled={pending !== null}
              className={cn(
                "focus-ring flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors",
                "hover:bg-accent/40 disabled:cursor-wait",
                active && "bg-primary/5",
                index > 0 && "border-t border-border",
              )}
            >
              <LocaleFlag locale={locale} className="h-8 w-8" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold text-foreground">{native}</span>
                {translated !== native ? (
                  <span className="block truncate text-sm text-slate-600">{translated}</span>
                ) : null}
              </span>
              {pending === locale ? (
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary" aria-hidden />
              ) : active ? (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                </span>
              ) : (
                <span className="h-6 w-6 shrink-0 rounded-full border-2 border-border" aria-hidden />
              )}
            </button>
          );
        })}
      </div>
      <p className="px-1 text-sm text-slate-600">{t("common:languageMoreSoon")}</p>
    </div>
  );
}
