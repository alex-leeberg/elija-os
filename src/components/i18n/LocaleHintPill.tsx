/**
 * Flag pill for the language affordance.
 *
 * Two visibility modes:
 *
 * - `persistent` (real pages: landing, /features, legal, info, FAQ, science,
 *   login, and every legal footer): ALWAYS visible, shows the flag of the
 *   language currently being read, and a tap opens the switcher drawer. Nothing
 *   dismisses it — switching the language must never be a one-way street.
 * - hint (drawers and overlays): appears only while another language is
 *   suggested by the device, and may be dismissed. Those surfaces are read on
 *   top of something else, so a permanent pill would compete with their own X.
 *
 * Tapping never navigates: `LocaleDrawer` opens above whatever is on screen.
 * Rendered after hydration so it can read `navigator`/`localStorage` safely.
 */
import { useEffect, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { LocaleFlag, LOCALE_NATIVE_NAME } from "@/components/i18n/LocaleFlag";
import { LocaleDrawer } from "@/components/i18n/LocaleDrawer";
import {
  dismissLocaleHint,
  isLocaleHintDismissed,
  readLocaleChoice,
  suggestLocaleHint,
} from "@/lib/i18n/localeHint";
import { cn } from "@/lib/utils";
import type { SupportedLocale } from "@/i18n";


export function LocaleHintPill({
  variant = "settings",
  className,
  persistent = false,
  compact = false,
  tone = "onLight",
  onAccepted,
  onVisibleChange,
}: {
  variant?: "settings" | "inline" | "header" | "navigation";
  className?: string;
  /** Always show the pill, with the ACTIVE language and no dismiss button. */
  persistent?: boolean;
  /** Footer treatment: flag only, tighter padding, no language name. */
  compact?: boolean;
  /** Surface the pill sits on: dark marketing chrome or light pages. */
  tone?: "onDark" | "onLight";
  /** Fires whenever the hint pill appears or disappears, so a host header can
   *  free up space (the demo shell hides its DEMO marker while it is up). */
  onVisibleChange?: (visible: boolean) => void;
  /** Public pages use this to put `?lang=` in the URL so SSR agrees. */
  onAccepted?: (locale: SupportedLocale) => void;
}) {
  const { t, i18n } = useTranslation(["common"]);
  const [suggested, setSuggested] = useState<SupportedLocale | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setSuggested(
      suggestLocaleHint({
        navigatorLanguages: navigator.languages ?? [navigator.language],
        activeLocale: i18n.language,
        explicitChoice: readLocaleChoice(),
        dismissed: isLocaleHintDismissed(),
      }),
    );
  }, [i18n.language]);

  const active = ((i18n.language.split("-")[0] as SupportedLocale) ?? "de") as SupportedLocale;
  const visible = persistent ? mounted : suggested !== null;

  useEffect(() => {
    onVisibleChange?.(visible);
  }, [visible, onVisibleChange]);

  const label = t("common:languageActiveAria", { language: LOCALE_NATIVE_NAME[active] });
  const title = t("common:languageActive", { language: LOCALE_NATIVE_NAME[active] });

  const silence = () => {
    dismissLocaleHint();
    setSuggested(null);
  };

  return (
    <>
      {visible ? (
        variant === "navigation" ? (
        <span
          className={cn(
            "flex h-11 w-full shrink-0 items-center gap-0 overflow-hidden rounded-full border border-border glass-slate p-0 shadow-sm",
            className,
          )}
        >
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex h-11 min-w-11 flex-1 items-center justify-center gap-1.5 rounded-full rounded-r-none p-0 text-sm font-medium text-bright-foreground"
            aria-label={label}
            title={title}
          >
            <LocaleFlag locale={active} className="h-5 w-5" />
          </button>
          {persistent ? null : (
            <button
              type="button"
              onClick={silence}
              className="flex h-11 min-w-11 items-center justify-center rounded-l-none rounded-r-full border-l border-border/60 text-bright-foreground"
              aria-label={t("common:dismiss")}
            >
              <X className="h-3 w-3" aria-hidden />
            </button>
          )}
        </span>
        ) : (
        <span
          className={cn(
            "locale-pill",
            tone === "onDark" ? "locale-pill--on-dark" : "locale-pill--on-light",
            compact && "locale-pill--compact",
            className,
          )}
        >
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="locale-pill__main focus-ring"
            aria-label={label}
            title={title}
          >
            <LocaleFlag locale={active} className="h-5 w-5" />
            <span className="locale-pill__code">{active.toUpperCase()}</span>
            {compact ? null : <ChevronDown className="locale-pill__chevron" aria-hidden />}
          </button>
          {persistent ? null : (
            <button
              type="button"
              onClick={silence}
              className="locale-pill__dismiss focus-ring"
              aria-label={t("common:dismiss")}
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          )}
        </span>
        )
      ) : null}

      <LocaleDrawer open={drawerOpen} onOpenChange={setDrawerOpen} onSelected={onAccepted} />
    </>
  );
}
