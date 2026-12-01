/**
 * Shared segmented time-range preset bar.
 *
 * Drives the Somatogram chart's X-axis zoom (1W / 1M / 1Q / 1Y / 3Y / All)
 * AND the Timeline's metric-window picker (when a single numeric metric
 * filter is active). The translation keys are the same on both screens so
 * EN/DE labels stay in sync.
 */
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";
import {
  PRESET_KEYS,
  type SomatogramPresetKey,
} from "@/lib/medical/kiggs/presetZoom";

export type TimeRangePresetKey = SomatogramPresetKey;

export function TimeRangePresetBar({
  active,
  onSelect,
  ariaLabel,
  className,
}: {
  active: TimeRangePresetKey | null;
  onSelect: (key: TimeRangePresetKey) => void;
  ariaLabel?: string;
  className?: string;
}) {
  const { t } = useTranslation(["history"]);
  return (
    <div
      role="tablist"
      aria-label={
        ariaLabel ??
        t("history:somatogram.chart.presetLabel", { defaultValue: "Time range" })
      }
      className={cn(
        "inline-flex h-8 items-center rounded-full border border-border glass-slate p-0.5 text-sm font-medium",
        className,
      )}
    >
      {PRESET_KEYS.map((k) => {
        const isActive = active === k;
        return (
          <button
            key={k}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onSelect(k)}
            className={cn(
              "h-7 min-w-[36px] rounded-full px-2.5 transition-colors",
              isActive
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(`history:somatogram.preset.${k}`, { defaultValue: k.toUpperCase() })}
          </button>
        );
      })}
    </div>
  );
}
