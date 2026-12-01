/**
 * PlanSplitHero — the Plan tab's opening move: "plan it yourself" vs
 * "let the Bear plan it", with tomorrow's projected energy account shown
 * above both, so the choice is made against the energy budget.
 *
 * The Bear half carries the brand logo, not a generic sparkle icon: it is the
 * same Bear the child talks to, and it should look like it everywhere.
 */
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { PencilLine } from "lucide-react";

import { GlassPanel } from "@/components/ui/glass-panel";
import { Button } from "@/components/ui/button";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";
import { getEnergyLedgerStateFn } from "@/server/energyLedger.functions";

import { EnergySegmentBar } from "./EnergySegmentBar";
import { openTideOverlay } from "@/lib/energy/tideOverlayStore";

/** Where the Day spoke reads the requested planning mode from. */
export const PLAN_INTENT_KEY = "elija.planIntent";

export function PlanSplitHero({
  planDate,
  onOpenPlanner,
}: {
  planDate: string;
  /** Opens the planner surface — the Plan tab hands over a fullscreen overlay. */
  onOpenPlanner: () => void;
}) {
  const { t } = useTranslation(["planner"]);
  const loadState = useServerFn(getEnergyLedgerStateFn);
  const [state, setState] = useState<{ startCharge: number; endCharge: number; tide?: { afterglow: number } } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const result = await loadState({ data: { accessToken, planDate } }).catch(() => null);
      if (!active || !result) return;
      setState(result as { startCharge: number; endCharge: number; tide?: { afterglow: number } });
    })();
    return () => {
      active = false;
    };
  }, [loadState, planDate]);

  const go = useCallback(
    (intent: "self" | "ai") => {
      try {
        window.sessionStorage.setItem(PLAN_INTENT_KEY, intent);
      } catch {
        /* private mode — the planner just opens in its default state */
      }
      onOpenPlanner();
    },
    [onOpenPlanner],
  );

  return (
    <GlassPanel className="rounded-[26px] p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold">
              {t("planner:energy.planHero.title")}
            </h2>
            <p className="mt-1 text-base text-muted-foreground">
              {state
                ? t("planner:energy.planHero.preview", {
                    start: state.startCharge,
                    end: state.endCharge,
                  })
                : t("planner:energy.planHero.subtitle")}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={openTideOverlay}
            aria-label={t("planner:energy.explainer.title")}
            className="focus-ring grid h-11 w-11 shrink-0 place-items-center rounded-full bg-muted/60"
          >
            <span className="font-feature-display text-[1.75rem] font-bold italic leading-none" aria-hidden="true">i</span>
          </Button>
        </div>

        <EnergySegmentBar
          charge={state?.startCharge ?? 100}
          forecast={state?.endCharge ?? null}
          label={t("planner:energy.barLabel")}
          afterglow={state?.tide?.afterglow ?? null}
          afterglowLabel={t("planner:energy.tide.floodAria", { value: state?.tide?.afterglow ?? 0 })}
          className="mt-3"
        />

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => go("self")}
            className="focus-ring flex min-h-16 flex-col items-start justify-center gap-1 rounded-2xl bg-muted/60 px-3 text-left"
          >
            <PencilLine className="h-5 w-5" aria-hidden="true" />
            <span className="text-base font-semibold">{t("planner:energy.planHero.self")}</span>
          </button>
          <button
            type="button"
            onClick={() => go("ai")}
            className="focus-ring flex min-h-16 flex-col items-start justify-center gap-1 rounded-2xl bg-bright px-3 text-left text-bright-foreground"
          >
            <img
              src={STATIC_BRAND_LOGO_URL}
              alt=""
              className="h-7 w-7 rounded-xl border border-bright-foreground/40 object-cover"
            />
            <span className="text-base font-semibold">{t("planner:energy.planHero.ai")}</span>
          </button>
        </div>
    </GlassPanel>
  );
}
