/**
 * Phase 3 audit — Gap 3.
 * Shows a one-time dismissible nudge in the admin shell when the active
 * child profile has no `biological_sex` set. Without it, the KiGGS branch
 * of the Bear-Brain medical context tool silently returns observations
 * without percentile bands and never detects trends.
 *
 * Clinical guardrail: we DO NOT infer sex from pronouns. The caregiver
 * must explicitly set it in the profile editor.
 *
 * Contrast: the Live tab paints a deep navy background, where the old amber
 * tint was effectively unreadable. The banner therefore uses the blue glass
 * surface with light text, and its CTA opens the profile drawer in place
 * instead of routing away to Settings.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, X } from "lucide-react";

import { GlassPanel } from "@/components/ui/glass-panel";
import { IconChip } from "@/components/ui/icon-chip";
import { useChildProfileDrawer } from "@/components/admin/ChildProfileDrawerHost";
import { supabase } from "@/integrations/supabase/client";
import { getChildProfileFn } from "@/server/childProfile.functions";

const DISMISS_KEY = "elija.biologicalSexNudge.dismissed";

export function BiologicalSexNudgeBanner() {
  const { t } = useTranslation(["settings"]);
  const loadFn = useServerFn(getChildProfileFn);
  const { openChildProfile, closedAt } = useChildProfileDrawer();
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
        setShow(Boolean(profile && !profile.biologicalSex));
      } catch {
        /* noop */
      }
    })();
    return () => {
      alive = false;
    };
    // `closedAt` re-checks right after the drawer closes, so saving the field
    // makes the banner disappear without a reload.
  }, [loadFn, closedAt]);

  if (!show) return null;

  return (
    <GlassPanel tone="blue" className="mb-3 flex items-start gap-3 p-3">
      <IconChip tone="blue" size="sm">
        <AlertTriangle aria-hidden="true" />
      </IconChip>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-base font-medium leading-relaxed text-white">
          {t("settings:child.biologicalSexNudge.body")}
        </p>
        <button
          type="button"
          onClick={openChildProfile}
          className="inline-flex min-h-11 items-center rounded-full border border-white/30 bg-white/15 px-4 text-base font-semibold text-white hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          {t("settings:child.biologicalSexNudge.cta")}
        </button>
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
        className="-m-1 flex h-11 w-11 items-center justify-center rounded-full text-white/80 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </GlassPanel>
  );
}
