/**
 * TidePanel — the Gezeiten-Modell inside the energy drawer: the afterglow
 * ("Nachhall") strip, tomorrow's expected bill, overheat + learning notes, and
 * the one-tap review list for legacy "charging" activities.
 */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Waves } from "lucide-react";
import { useTranslation } from "react-i18next";

import { TIDE } from "@elija-os/core/energy/tide";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { setConceptTwoAxisFn } from "@/server/energyLedger.functions";
import { useFounderFlag } from "@/lib/founder/useFounderFlag";
import { type AfterBattery, type StartFeel } from "@elija-os/core/energy/twoAxisModel";
import type { AfterglowTendency } from "@elija-os/core/energy/energyModelV2";
import { Button } from "@/components/ui/button";
import type { TideState } from "@/types/tideState";
import tideArtwork from "@/assets/gezeiten-model.jpeg.asset.json";
import { openTideOverlay } from "@/lib/energy/tideOverlayStore";
import { shouldOpenOverlay } from "@/lib/navigation/hybridOverlayLink";

import { GlassPanel } from "@/components/ui/glass-panel";

import { EnergyReviewOverlay } from "./EnergyReviewOverlay";

export function TidePanel({
  tide,
  childName,
  readOnly,
  onChanged,
}: {
  tide: TideState;
  childName: string;
  readOnly?: boolean;
  onChanged: () => void | Promise<void>;
}) {
  const { t } = useTranslation(["planner"]);
  const saveTwoAxis = useServerFn(setConceptTwoAxisFn);
  const isFounder = useFounderFlag();
  const [draft2, setDraft2] = useState<Record<string, { feel: StartFeel; battery: AfterBattery; afterglowOverride: AfterglowTendency | null }>>({});
  const [openReview, setOpenReview] = useState(false);
  const name = childName || t("planner:energy.tide.questionFallback");

  const pct = Math.min(100, Math.round((tide.morningPenaltyTomorrow / TIDE.maxMorningPenalty) * 100));

  async function confirmTwoAxis(
    id: string,
    current: { feel: StartFeel; battery: AfterBattery; afterglowOverride: AfterglowTendency | null },
    allFamilies: boolean,
  ) {
    if (readOnly) return;
    const accessToken = await getFreshAccessToken();
    if (!accessToken) throw new Error("no-session");
    await saveTwoAxis({
        data: {
          accessToken,
          conceptId: id,
          startFeel: current.feel,
          afterBattery: current.battery,
          afterglowOverride: current.afterglowOverride,
          allFamilies,
        },
    });
    await onChanged();
  }

  return (
    <GlassPanel tone="ink" className="ink-tokens tide-drawer-panel mt-4 overflow-hidden rounded-2xl p-0">
      <div className="relative h-28 overflow-hidden">
        <img src={tideArtwork.url} alt="" className="h-full w-full object-cover object-[center_68%]" />
        <div className="tide-drawer-art-fade absolute inset-0" aria-hidden="true" />
      </div>
      <div className="space-y-3 px-4 pb-4">
      <div className="flex items-center gap-2">
        <Waves className="h-5 w-5 text-foreground" aria-hidden="true" />
        <h3 className="text-base font-semibold text-foreground">
          {t("planner:energy.tide.afterglowTomorrow")}
        </h3>
      </div>

      <div
        className="h-2 w-full overflow-hidden rounded-full bg-energy-track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={TIDE.maxMorningPenalty}
        aria-valuenow={tide.morningPenaltyTomorrow}
        aria-label={t("planner:energy.tide.afterglowTomorrow")}
      >
        <div className="h-full rounded-full bg-energy-forecast" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-base text-foreground">
        {tide.morningPenaltyTomorrow > 0
          ? t("planner:energy.tide.afterglowValue", { value: tide.morningPenaltyTomorrow })
          : t("planner:energy.tide.afterglowNone")}
      </p>

      {tide.carryPenalty > 0 ? (
        <p className="text-base text-muted-foreground">
          {t("planner:energy.tide.carry", { value: tide.carryPenalty })}
        </p>
      ) : null}
      {tide.overheatLabel ? (
        <p className="text-base font-medium text-energy-low">
          {t("planner:energy.tide.overheat", { label: tide.overheatLabel })}
        </p>
      ) : null}
      {tide.learnedFrom != null ? (
        <p className="text-base text-muted-foreground">
          {t("planner:energy.tide.learned", {
            childName: name,
            from: Math.round(tide.learnedFrom * 100),
            to: Math.round(tide.afterglowFactor * 100),
          })}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t("planner:energy.tide.factor", { value: Math.round(tide.afterglowFactor * 100) })}
        </p>
      )}

      {tide.reviewConcepts.length > 0 ? (
        <div className="border-t border-border pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpenReview(true)}
            className="focus-ring min-h-12 w-full justify-between rounded-xl border-tide-line bg-tide-glass px-3 text-left text-tide-foreground hover:bg-tide-glass hover:text-tide-foreground"
            aria-label={t("planner:energy.twoAxis.reviewOpen")}
          >
            <span className="text-base font-semibold text-foreground">
              {t("planner:energy.tide.reviewTitle", { count: tide.reviewConcepts.length })}
            </span>
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      <Link
        to="/energie"
        search={{ lang: undefined }}
        onClick={(event) => {
          if (!shouldOpenOverlay(event)) return;
          event.preventDefault();
          openTideOverlay();
        }}
        className="focus-ring inline-flex min-h-11 items-center gap-1 text-base font-semibold text-foreground underline underline-offset-4"
      >
        {t("planner:energy.tide.learnMore")}
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Link>
      </div>
      <EnergyReviewOverlay
        open={openReview}
        concepts={tide.reviewConcepts}
        drafts={draft2}
        setDrafts={setDraft2}
        isFounder={isFounder}
        readOnly={readOnly}
        onClose={() => setOpenReview(false)}
        onConfirm={confirmTwoAxis}
      />
    </GlassPanel>
  );
}
