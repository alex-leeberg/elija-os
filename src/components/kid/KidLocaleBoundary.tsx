/**
 * Kid View speaks its own language: the family's kid setting, else the
 * parent's app language (resolveKidLocale). A cloned i18n instance keeps the
 * parent's language untouched on the same device. Kid texts, translated
 * content and the kid/bear voice all read this instance.
 */
import { useEffect, useMemo, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";

import { resolveKidLocale } from "@elija-os/core/i18n/contentLocale";
import { useLiveState } from "@/lib/live/liveStateContext";

export function KidLocaleBoundary({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const { liveKidViewSettings } = useLiveState();
  const parent = (i18n.resolvedLanguage || i18n.language || "de").slice(0, 2);
  const kid = resolveKidLocale(liveKidViewSettings?.kidLocale ?? null, parent);
  const kidI18n = useMemo(() => i18n.cloneInstance({ lng: kid }), [i18n, kid]);
  useEffect(() => {
    if (kidI18n.language !== kid) void kidI18n.changeLanguage(kid);
  }, [kidI18n, kid]);
  if (kid === parent) return <>{children}</>;
  return <I18nextProvider i18n={kidI18n}>{children}</I18nextProvider>;
}
