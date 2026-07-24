/**
 * Phase 3 audit — Gap 3.
 * Shows a one-time dismissible nudge in the admin shell when the active
 * child profile has no `biological_sex` set. Without it, the KiGGS branch
 * of the Bear-Brain medical context tool silently returns observations
 * without percentile bands and never detects trends.
 *
 * Clinical guardrail: we DO NOT infer sex from pronouns. The caregiver
 * must explicitly set it in the profile editor.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, X } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { getChildProfileFn } from "@/server/childProfile.functions";

const DISMISS_KEY = "elija.biologicalSexNudge.dismissed";

export function BiologicalSexNudgeBanner() {
  const { t } = useTranslation(["settings"]);
  const loadFn = useServerFn(getChildProfileFn);
  const [show, setShow] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (typeof window !== "undefined" && localStorage.getItem(DISMISS_KEY) === "1") return;
        const { data: sess } = await supabase.auth.getSession();
        const token = sess.session?.access_token;
        if (!token) return;
        const profile = await loadFn({ data: { accessToken: token } });
        if (!alive) return;
        // Show only when a profile exists but biological_sex is unset.
        if (profile && !profile.biologicalSex) setShow(true);
      } catch {
        /* noop */
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadFn]);

  if (!show) return null;

  return (
    <div className="mb-3 flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-amber-900 dark:text-amber-100">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-[13px] font-medium leading-5">
          {t("settings:child.biologicalSexNudge.body")}
        </p>
        <Link
          to="/admin/settings"
          className="inline-block text-[12px] font-semibold underline underline-offset-2"
        >
          {t("settings:child.biologicalSexNudge.cta")}
        </Link>
      </div>
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem(DISMISS_KEY, "1");
          } catch {
            /* noop */
          }
          setShow(false);
        }}
        aria-label={t("settings:child.biologicalSexNudge.dismiss")}
        className="rounded-full p-1 text-amber-900/70 hover:bg-amber-500/20 dark:text-amber-100/70"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
