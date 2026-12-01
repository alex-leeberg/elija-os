import { Check, Waves } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  AFTERGLOW_TENDENCY_ORDER,
  ENERGY_STEP_V2_GLYPH,
  ENERGY_STEP_V2_ORDER,
  type AfterglowTendency,
  type EnergyStepV2,
} from "@elija-os/core/energy/energyModelV2";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EnergyStepV2Picker({
  value,
  onChange,
  disabled,
}: {
  value: EnergyStepV2 | null;
  onChange: (value: EnergyStepV2) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation(["planner"]);
  return (
    <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={t("planner:energy.modelV2.todayQuestion")}>
      {ENERGY_STEP_V2_ORDER.map((step) => (
        <Button
          key={step}
          type="button"
          variant="outline"
          role="radio"
          aria-checked={value === step}
          aria-label={t(`planner:energy.modelV2.steps.${step}`)}
          disabled={disabled}
          onClick={() => onChange(step)}
          className={cn(
            "h-12 rounded-xl px-1 text-base font-bold",
            value === step
              ? "border-bright bg-bright text-bright-foreground hover:bg-bright/90"
              : "border-border bg-muted/50 text-foreground hover:bg-muted",
          )}
        >
          {ENERGY_STEP_V2_GLYPH[step]}
        </Button>
      ))}
    </div>
  );
}

export function AfterglowTendencyPicker({
  value,
  onChange,
  disabled,
  compact = false,
}: {
  value: AfterglowTendency | null;
  onChange: (value: AfterglowTendency) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const { t } = useTranslation(["planner"]);
  return (
    <div className="grid gap-2" role="radiogroup" aria-label={t("planner:energy.modelV2.afterglowQuestion")}>
      {AFTERGLOW_TENDENCY_ORDER.map((tendency) => (
        <Button
          key={tendency}
          type="button"
          variant="outline"
          role="radio"
          aria-checked={value === tendency}
          disabled={disabled}
          onClick={() => onChange(tendency)}
          className={cn(
            "h-auto min-h-11 justify-start rounded-xl px-3 py-2 text-left",
            value === tendency
              ? "border-bright bg-bright text-bright-foreground hover:bg-bright/90"
              : "border-border bg-muted/40 text-foreground hover:bg-muted",
          )}
        >
          <Waves className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-base font-semibold">{t(`planner:energy.modelV2.afterglow.${tendency}.label`)}</span>
            {!compact ? <span className="text-sm font-normal opacity-80">{t(`planner:energy.modelV2.afterglow.${tendency}.help`)}</span> : null}
          </span>
          {value === tendency ? <Check className="ml-auto h-4 w-4 shrink-0" aria-hidden="true" /> : null}
        </Button>
      ))}
    </div>
  );
}