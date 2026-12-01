import { useMemo, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import i18n from "@/i18n";

/** Per-page public locale, with the shared resource store for live CMS edits. */
export function PublicLandingLocale({ locale, children }: { locale: "de" | "en"; children: ReactNode }) {
  const instance = useMemo(() => i18n.cloneInstance({ lng: locale }), [locale]);
  return <I18nextProvider i18n={instance}>{children}</I18nextProvider>;
}