/**
 * EnergyToolbarStrip — the six segments, and nothing else, docked at the
 * bottom edge of the sticky planner toolbox.
 *
 * The full Energy card scrolls away as soon as the parent starts working on
 * the plan, which is exactly when the budget matters. This strip keeps the
 * account permanently in view: current charge lit, projected charge while
 * scrolling, and the tint of the card that currently drives the prediction.
 *
 * CONTRACT: the scroll-driven prediction (number, segments, tint) is a core
 * feature of both Live and Plan. Do not remove it without an explicit request.
 * The segments here are read-only — the child's ribbon and the big Energy card
 * are the only places where the level can be corrected by tapping.
 *
 * LAYOUT CONTRACT: the row is shaped like a plan card (`min-h-16`, `rounded-xl`)
 * and carries the toolbox collapse button in its `leading` slot, so collapsing
 * the toolbox costs no extra vertical space at all.
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ENERGY_STEP_V2_GLYPH, energyStepV2FromDelta } from "@elija-os/core/energy/energyModelV2";
import { washClassForDelta } from "@elija-os/core/energy/energyColor";

import { cn } from "@/lib/utils";
import { useEnergyLedger } from "@/lib/energy/useEnergyLedger";

import { EnergySegmentBar } from "./EnergySegmentBar";

export function EnergyToolbarStrip({
  planDate,
  tone = "default",
  leading,
  className,
}: {
  planDate: string;
  tone?: "default" | "light";
  /** Slot on the left, in the width of a plan card's minute rail. */
  leading?: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation(["planner"]);
  const { state, charge, forecast, previewLabel, previewDelta } = useEnergyLedger(planDate);
  const afterglow = state?.tide?.afterglow ?? null;
  const isPreviewing = previewLabel != null && forecast != null;
  const displayCharge = isPreviewing ? (forecast as number) : charge;
  const textOnLight = tone === "light";

  return (
    <div
      className={cn(
        "flex min-h-16 items-center gap-2 rounded-xl px-2 py-2 transition-colors duration-300",
        isPreviewing ? washClassForDelta(previewDelta) : "bg-transparent",
        className,
      )}
      aria-live="polite"
    >
      {leading ? <div className="flex shrink-0 items-center justify-center">{leading}</div> : null}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "truncate text-xs font-semibold uppercase tracking-wide",
              textOnLight ? "text-slate-600" : "text-muted-foreground",
            )}
          >
            {t("planner:energy.barLabel")}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {isPreviewing && previewDelta != null ? (
              <span
                className={cn(
                  "tabular-nums text-sm font-semibold",
                  textOnLight ? "text-slate-700" : "text-foreground/80",
                )}
                aria-hidden="true"
              >
                {ENERGY_STEP_V2_GLYPH[energyStepV2FromDelta(previewDelta)]}
              </span>
            ) : null}
            <span
              className={cn(
                "shrink-0 tabular-nums text-base font-semibold",
                textOnLight ? "text-slate-900" : "text-foreground",
              )}
            >
              {displayCharge}%
            </span>
          </span>
        </div>
        <EnergySegmentBar
          charge={displayCharge}
          size="compact"
          label={t("planner:energy.barLabel")}
          afterglow={afterglow}
          afterglowLabel={t("planner:energy.tide.floodAria", { value: afterglow ?? 0 })}
          className="mt-1.5"
        />
      </div>
    </div>
  );
}
