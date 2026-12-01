import { useState } from "react";
import { DoorOpen, Waves } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  AFTER_BATTERY_EMOJI,
  AFTER_BATTERY_ORDER,
  START_FEEL_EMOJI,
  START_FEEL_ORDER,
  resolveTwoAxis,
  type AfterBattery,
  type StartFeel,
} from "@elija-os/core/energy/twoAxisModel";
import { transitionCostFor } from "@elija-os/core/energy/twoAxisModel";
import {
  ENERGY_STEP_V2_DELTA,
  ENERGY_STEP_V2_GLYPH,
  type AfterglowTendency,
} from "@elija-os/core/energy/energyModelV2";
import { signedEnergyLabel } from "@elija-os/core/energy/impactScale";
import { Button } from "@/components/ui/button";
import { ENERGY_WAVE_VISUAL } from "@/lib/energy/waveVisual";
import { cn } from "@/lib/utils";
import { AfterglowTendencyPicker } from "./EnergyModelV2Picker";

function EmojiRow<T extends string>({
  order,
  emoji,
  value,
  onChange,
  labelKey,
  ariaLabel,
  valueKey,
}: {
  order: readonly T[];
  emoji: Record<T, string>;
  value: T;
  onChange: (v: T) => void;
  labelKey: (v: T) => string;
  ariaLabel: string;
  valueKey?: (v: T) => string;
}) {
  return (
    <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={ariaLabel}>
      {order.map((option) => {
        const active = value === option;
        return (
          <Button
            key={option}
            type="button"
            variant="ghost"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option)}
            className={cn(
              "focus-ring h-auto min-w-0 flex-col justify-start gap-1.5 whitespace-normal rounded-xl p-0 text-foreground hover:bg-transparent hover:text-foreground",
            )}
          >
            <span
              className={cn(
                "grid aspect-square w-full min-w-0 place-items-center rounded-xl border text-2xl leading-none transition-colors sm:text-3xl",
                active
                  ? "border-bright bg-bright text-bright-foreground shadow-sm"
                  : "border-border bg-muted/55 text-foreground hover:bg-muted",
              )}
              aria-hidden="true"
            >
              {emoji[option]}
            </span>
            <span className="flex min-h-10 w-full min-w-0 items-start justify-center break-words text-center text-sm font-semibold leading-tight text-foreground">
              {labelKey(option)}
            </span>
            {valueKey ? (
              <span className="text-sm font-medium tabular-nums text-muted-foreground">
                {valueKey(option)}
              </span>
            ) : null}
          </Button>
        );
      })}
    </div>
  );
}

/**
 * The only energy input for an activity: two emoji questions. Label and
 * afterglow below are computed by the shared two-axis rule.
 */
export function TwoAxisEnergyEditor({
  feel,
  battery,
  afterglowOverride,
  onChange,
  reason,
}: {
  feel: StartFeel;
  battery: AfterBattery;
  afterglowOverride: AfterglowTendency | null;
  onChange: (next: {
    feel: StartFeel;
    battery: AfterBattery;
    afterglowOverride: AfterglowTendency | null;
  }) => void;
  reason?: string | null;
}) {
  const { t } = useTranslation(["planner"]);
  const [adjustOpen, setAdjustOpen] = useState(afterglowOverride != null);
  const result = resolveTwoAxis({ feel, battery, afterglowOverride });
  const delta = ENERGY_STEP_V2_DELTA[result.step];
  const visual = ENERGY_WAVE_VISUAL[result.step];
  const set = (
    patch: Partial<{
      feel: StartFeel;
      battery: AfterBattery;
      afterglowOverride: AfterglowTendency | null;
    }>,
  ) => onChange({ feel, battery, afterglowOverride, ...patch });

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-base font-semibold text-foreground">
          {t("planner:energy.twoAxis.startQuestion")}
        </p>
        <EmojiRow
          order={START_FEEL_ORDER}
          emoji={START_FEEL_EMOJI}
          value={feel}
          onChange={(v) => set({ feel: v })}
          labelKey={(v) => t(`planner:energy.twoAxis.feel.${v}`)}
          ariaLabel={t("planner:energy.twoAxis.startQuestion")}
        />
      </div>
      <div>
        <div className="mb-2 flex items-end justify-between gap-3">
          <p className="text-base font-semibold text-foreground">
          {t("planner:energy.twoAxis.batteryQuestion")}
          </p>
          <span className="shrink-0 text-sm font-medium text-muted-foreground">
            {t("planner:energy.twoAxis.baseValue")}
          </span>
        </div>
        <EmojiRow
          order={AFTER_BATTERY_ORDER}
          emoji={AFTER_BATTERY_EMOJI}
          value={battery}
          onChange={(v) => set({ battery: v })}
          labelKey={(v) => t(`planner:energy.twoAxis.battery.${v}`)}
          valueKey={(v) => signedEnergyLabel(ENERGY_STEP_V2_DELTA[resolveTwoAxis({ feel, battery: v }).step])}
          ariaLabel={t("planner:energy.twoAxis.batteryQuestion")}
        />
      </div>

      <div className={cn("overflow-hidden rounded-2xl border shadow-sm", visual.surfaceClass)} aria-live="polite">
        <div className="relative h-24 overflow-hidden">
          <img src={visual.imageUrl} alt="" className="h-full w-full object-cover" />
          <div className="energy-result-wave-fade absolute inset-0" aria-hidden="true" />
          <p className="absolute inset-x-4 bottom-3 text-xs font-bold uppercase tracking-wide text-tide-foreground">
            {t("planner:energy.twoAxis.resultTitle")}
          </p>
        </div>
        <div className="space-y-3 p-4 text-tide-ink">
          <div className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-current/15 pb-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide opacity-70">{t("planner:energy.twoAxis.batteryResult")}</p>
              <p className="mt-1 text-base font-semibold">{t(`planner:energy.modelV2.steps.${result.step}`)}</p>
            </div>
            <span className={cn("flex items-baseline gap-2", visual.accentClass)}>
              <span className="text-3xl font-bold tabular-nums">{ENERGY_STEP_V2_GLYPH[result.step]}</span>
              <span className="text-lg font-semibold tabular-nums">{signedEnergyLabel(delta)}</span>
            </span>
          </div>
          <div className="grid grid-cols-[auto_1fr] items-start gap-3 border-b border-current/15 pb-3">
            <Waves className="mt-0.5 h-5 w-5" aria-hidden="true" />
            <div>
              <p className="text-base font-semibold">{t(`planner:energy.modelV2.afterglow.${result.afterglow}.label`)}</p>
              <p className="text-sm opacity-75">{result.afterglowOverridden ? t("planner:energy.twoAxis.overridden") : t("planner:energy.twoAxis.computed")}</p>
            </div>
          </div>
          <p className="text-base leading-relaxed">{t(`planner:energy.twoAxis.insight.${result.insight}`)}</p>
        {result.transitionHint ? (
            <p className="flex items-start gap-2 text-sm font-medium">
              <DoorOpen className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t("planner:energy.twoAxis.transitionCost", { value: Math.abs(transitionCostFor(feel)) })}</span>
            </p>
        ) : null}
        {reason ? <p className="text-sm opacity-75">{reason}</p> : null}
        <Button
          type="button"
          variant="ghost"
          className="focus-ring min-h-11 justify-start px-0 text-sm font-semibold text-tide-ink underline underline-offset-4 hover:bg-transparent hover:text-tide-ink"
          onClick={() => {
            if (adjustOpen && afterglowOverride != null) set({ afterglowOverride: null });
            setAdjustOpen((open) => !open);
          }}
        >
          {adjustOpen && afterglowOverride != null
            ? t("planner:energy.twoAxis.resetAdjust")
            : t("planner:energy.twoAxis.adjust")}
        </Button>
        {adjustOpen ? (
          <div className="mt-2">
            <AfterglowTendencyPicker
              compact
              value={result.afterglow}
              onChange={(v) =>
                set({ afterglowOverride: v === result.computedAfterglow ? null : v })
              }
            />
          </div>
        ) : null}
        </div>
      </div>
    </div>
  );
}

export function twoAxisReasonText(
  t: (key: string, opts?: Record<string, unknown>) => string,
  reason: string | null | undefined,
): string | null {
  if (!reason) return null;
  const [key, count] = reason.split(":");
  return (
    t(`planner:energy.twoAxis.reason.${key}`, { count: Number(count ?? 0), defaultValue: "" }) ||
    null
  );
}
