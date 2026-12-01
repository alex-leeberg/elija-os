/**
 * DemandLevelPicker — the ONE value parents maintain per activity under the
 * Gezeiten-Modell: "What does this do to {{childName}}?". It asks for demand,
 * never for loudness: a wild trampoline session is simply "regulates".
 */
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";

import { DEMAND_ORDER, type DemandLevel } from "@elija-os/core/energy/tide";
import { cn } from "@/lib/utils";

const DOT: Record<DemandLevel, string> = {
  regulates: "bg-energy-full",
  carries: "bg-energy-neutral",
  demands: "bg-energy-forecast",
  demandsHigh: "bg-energy-low",
  floods: "bg-energy-low ring-2 ring-energy-low/40",
};

export function DemandLevelPicker({
  value,
  onChange,
  disabled,
  compact = false,
}: {
  value: DemandLevel | null;
  onChange: (next: DemandLevel) => void;
  disabled?: boolean;
  /** Review list: labels only, examples hidden. */
  compact?: boolean;
}) {
  const { t } = useTranslation(["planner"]);
  return (
    <div role="radiogroup" className={cn("flex flex-col", compact ? "gap-1.5" : "gap-2")}>
      {DEMAND_ORDER.map((level) => {
        const selected = value === level;
        return (
          <button
            key={level}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(level)}
            className={cn(
              "focus-ring flex min-h-11 w-full items-center gap-3 rounded-xl border px-3 text-left transition-colors",
              compact ? "py-2" : "py-3",
              selected
                ? "border-foreground bg-muted text-foreground"
                : "border-border bg-transparent text-foreground hover:bg-muted/60",
              disabled && "opacity-60",
            )}
          >
            <span className={cn("h-3 w-3 shrink-0 rounded-full", DOT[level])} aria-hidden="true" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-base font-semibold text-foreground">
                {t(`planner:energy.tide.levels.${level}.label`)}
              </span>
              {!compact ? (
                <span className="text-sm text-muted-foreground">
                  {t(`planner:energy.tide.levels.${level}.examples`)}
                </span>
              ) : null}
            </span>
            {selected ? <Check className="h-5 w-5 shrink-0 text-foreground" aria-hidden="true" /> : null}
          </button>
        );
      })}
    </div>
  );
}
