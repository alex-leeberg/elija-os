/**
 * Applies the effective language once, app-wide, after hydration.
 *
 * Before this existed, a signed-in parent whose profile said `en` still saw the
 * whole app in German until they happened to open Settings > Language, because
 * that screen was the only place the profile locale was ever read.
 *
 * Precedence (see `pickEffectiveLocale`): explicit device choice > profile >
 * whatever i18next currently runs in > German. The device choice wins on
 * purpose — the public sandbox is reset regularly and a profile row must never
 * flip a language the parent picked on this device.
 */
import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";

import i18n from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { isDemoViewerIdentity } from "@/lib/demo/sandboxPolicy";
import { normalizeLocale, pickEffectiveLocale, readLocaleChoice } from "@/lib/i18n/localeHint";
import { setLocale } from "@/i18n";
import { getMyLocale } from "@/server/userLocale.functions";

export function LocaleBridge() {
  const getLocale = useServerFn(getMyLocale);

  useEffect(() => {
    let active = true;

    const explicit = readLocaleChoice();
    if (explicit) {
      if (normalizeLocale(i18n.language) !== explicit) setLocale(explicit);
      return;
    }

    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) return;
        // The public demo is one shared account: its profile row is nobody's
        // language preference. Honouring it produced the German-letter /
        // English-buttons mix every visitor saw.
        if (
          isDemoViewerIdentity({
            email: data.session?.user.email,
            userMetadata: data.session?.user.user_metadata ?? null,
          })
        ) {
          return;
        }
        const res = await getLocale({ data: { accessToken } });
        if (!active) return;
        const next = pickEffectiveLocale({ profile: res.locale, current: i18n.language });
        // Not an explicit choice on this device: apply it, never persist it.
        if (normalizeLocale(i18n.language) !== next) setLocale(next, { persist: false });
      } catch {
        /* A missing profile locale simply means "keep German". */
      }
    })();

    return () => {
      active = false;
    };
  }, [getLocale]);

  return null;
}
