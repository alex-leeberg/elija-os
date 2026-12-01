/**
 * Epic UI Refactor — sliding 3-way segmented control (List / Calendar / LineChart).
 *
 * A physical-feeling segmented control: a single dark "thumb" slides across
 * a light pill track. Icon-only so it stays at 36px height and fits the
 * compact action row on mobile.
 */
import { useTranslation } from "react-i18next";
import {
  CalendarDays,
  LineChart as LineChartIcon,
  List as ListIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

export type ShellView = "timeline" | "calendar" | "somatogram";

const OPTIONS: ReadonlyArray<{ v: ShellView; Icon: typeof ListIcon; labelKey: string }> = [
  { v: "timeline", Icon: ListIcon, labelKey: "view.timeline" },
  { v: "calendar", Icon: CalendarDays, labelKey: "view.calendar" },
  { v: "somatogram", Icon: LineChartIcon, labelKey: "view.somatogram" },
];

export function ViewSwitcher({
  active,
  onSelect,
}: {
  active: ShellView;
  onSelect: (v: ShellView) => void;
}) {
  const { t } = useTranslation(["history"]);
  const idx = Math.max(
    0,
    OPTIONS.findIndex((o) => o.v === active),
  );
  return (
    <div
      role="tablist"
      aria-label={t("history:view.label")}
      className="relative inline-flex h-11 items-center rounded-full border border-border glass-slate p-0.5"
    >
      {/* Sliding thumb */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-11 w-11 rounded-full bg-foreground shadow-sm transition-transform duration-200 ease-out"
        style={{ transform: `translateX(${idx * 2.75}rem)` }}
      />
      {OPTIONS.map(({ v, Icon, labelKey }) => {
        const isActive = v === active;
        const label = t(`history:${labelKey}`);
        return (
          <button
            key={v}
            role="tab"
            type="button"
            aria-selected={isActive}
            aria-label={label}
            title={label}
            onClick={() => onSelect(v)}
            className={cn(
              "relative z-10 flex h-11 w-11 items-center justify-center rounded-full transition-colors",
              isActive ? "text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
