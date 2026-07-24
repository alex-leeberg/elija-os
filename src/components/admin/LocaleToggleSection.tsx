import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { supabase } from "@/integrations/supabase/client";
import { setLocale, type SupportedLocale } from "@/i18n";
import { getMyLocale, updateMyLocale } from "@/server/userLocale.functions";
import { cn } from "@/lib/utils";

const OPTIONS: { value: SupportedLocale; labelKey: "english" | "german" }[] = [
  { value: "en", labelKey: "english" },
  { value: "de", labelKey: "german" },
];

export function LocaleToggleSection() {
  const { t, i18n } = useTranslation(["common"]);
  const getLocale = useServerFn(getMyLocale);
  const updateLocale = useServerFn(updateMyLocale);
  const [current, setCurrent] = useState<SupportedLocale>(
    (i18n.language?.split("-")[0] as SupportedLocale) ?? "en",
  );
  const [pending, setPending] = useState<SupportedLocale | null>(null);

  // Hydrate from server profile once on mount.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) return;
        const res = await getLocale({ data: { accessToken } });
        if (!active) return;
        const locale = (res.locale ?? "en") as SupportedLocale;
        setCurrent(locale);
        setLocale(locale);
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
    setLocale(locale);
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
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-foreground">{t("common:language")}</h3>
      </div>
      <div className="inline-flex rounded-full border border-border bg-background p-1">
        {OPTIONS.map((opt) => {
          const active = current === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleSelect(opt.value)}
              disabled={pending !== null}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
              aria-pressed={active}
            >
              {t(`common:${opt.labelKey}`)}
            </button>
          );
        })}
      </div>
    </section>
  );
}
