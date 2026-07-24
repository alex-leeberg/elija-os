/**
 * Phase 2 — Calendar view of the Life Timeline.
 *
 * Renders an unbounded `react-day-picker` (caption dropdown, `fromDate` =
 * Sept 2018) keyed off the same `DayRow[]` the timeline loads. Premium muted
 * styling — the default react-day-picker blue is overridden with neutral
 * slate so the calendar matches the rest of the admin shell.
 *
 * Click behavior: past/today → standard day drawer; future → drawer opens
 * in "future-prefill" mode (enforced by the Phase 2.5 guard inside
 * `DailyDrawer`).
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { DayPicker } from "react-day-picker";
import "react-day-picker/dist/style.css";

import { cn } from "@/lib/utils";
import { isWeekend } from "@/lib/time/isWeekend";
import { Button } from "@/components/ui/button";
import { CheckSquare, X } from "lucide-react";

export type CalendarDayRow = {
  dayDate: string;
  moodAvg: number | null;
  sleepAvg: number | null;
  eventCount: number;
  hasMeltdown: boolean;
  hasClinic: boolean;
  hasHoliday: boolean;
};

export function TimelineCalendarView({
  days,
  onPickDay,
  matchedIso,
  selectedIso,
  onLongPressDay,
  onMonthChange,
  selectMode,
  onToggleSelectMode,
}: {
  days: CalendarDayRow[];
  onPickDay: (iso: string) => void;
  /** Phase 3 — ISO strings of days that satisfy the active tag filter. */
  matchedIso?: Set<string>;
  /** Phase 5 — when set, render blue checkmarks for these ISO strings. */
  selectedIso?: ReadonlySet<string>;
  /** Phase 5 — long-press a day to enter select mode. */
  onLongPressDay?: (iso: string) => void;
  /** Phase polish — parent fetches `day_index` for the newly visible month. */
  onMonthChange?: (monthStart: Date) => void;
  /** Phase polish — drives the mobile-friendly "Select" toggle. */
  selectMode?: boolean;
  onToggleSelectMode?: () => void;
}) {
  const { t, i18n } = useTranslation(["history"]);
  const [visibleMonth, setVisibleMonth] = useState<Date>(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });

  const modifiers = useMemo(() => {
    const dataDays: Date[] = [];
    const meltdownDays: Date[] = [];
    const clinicDays: Date[] = [];
    const holidayDays: Date[] = [];
    const weekendDays: Date[] = [];
    const matchedDays: Date[] = [];
    const selectedDays: Date[] = [];
    for (const d of days) {
      const dt = new Date(`${d.dayDate}T12:00:00`);
      if (d.eventCount > 0 || d.moodAvg != null || d.sleepAvg != null) dataDays.push(dt);
      if (d.hasMeltdown) meltdownDays.push(dt);
      if (d.hasClinic) clinicDays.push(dt);
      if (d.hasHoliday) holidayDays.push(dt);
      if (isWeekend(d.dayDate)) weekendDays.push(dt);
      if (matchedIso?.has(d.dayDate)) matchedDays.push(dt);
      if (selectedIso?.has(d.dayDate)) selectedDays.push(dt);
    }
    return { dataDays, meltdownDays, clinicDays, holidayDays, weekendDays, matchedDays, selectedDays };
  }, [days, matchedIso, selectedIso]);

  return (
    <div className={cn("rounded-2xl border border-border bg-card p-3 pointer-events-auto")}>
      {onToggleSelectMode && (
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <span className="text-xs text-muted-foreground">
            {selectMode ? t("history:view.selectHint") : ""}
          </span>
          <Button
            type="button"
            size="sm"
            variant={selectMode ? "default" : "outline"}
            onClick={onToggleSelectMode}
            className="h-8 gap-1.5"
            aria-pressed={selectMode}
          >
            {selectMode ? (
              <>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                {t("history:view.exitSelect")}
              </>
            ) : (
              <>
                <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                {t("history:view.select")}
              </>
            )}
          </Button>
        </div>
      )}
      <DayPicker
        mode="single"
        captionLayout="dropdown"
        startMonth={new Date(2018, 8, 1)}
        endMonth={new Date(new Date().getFullYear() + 2, 11, 31)}
        showOutsideDays
        weekStartsOn={1}
        locale={undefined}
        month={visibleMonth}
        onMonthChange={(m) => {
          setVisibleMonth(m);
          onMonthChange?.(m);
        }}
        modifiers={{
          hasData: modifiers.dataDays,
          weekendDay: modifiers.weekendDays,
          meltdownDay: modifiers.meltdownDays,
          clinicDay: modifiers.clinicDays,
          holidayDay: modifiers.holidayDays,
          matchedDay: modifiers.matchedDays,
          bulkSelected: modifiers.selectedDays,
        }}
        classNames={{
          // Strip the default blue: muted slate everywhere.
          nav: "flex items-center gap-1",
          button_previous:
            "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors",
          button_next:
            "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors",
          caption_label: "text-sm font-medium text-foreground",
          dropdowns: "flex items-center gap-1 text-sm font-medium text-foreground",
          today:
            "bg-slate-100 text-slate-900 rounded-md dark:bg-slate-800 dark:text-slate-100",
          selected:
            "bg-slate-900 text-white rounded-md dark:bg-slate-100 dark:text-slate-900",
          day: "relative h-9 w-9 text-center text-sm rounded-md",
          day_button:
            "h-9 w-9 rounded-md p-0 font-normal hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400",
          outside: "text-muted-foreground/50",
          disabled: "opacity-40",
        }}
        modifiersClassNames={{
          weekendDay: "text-muted-foreground",
          // Phase 3 — pastel yellow highlight for tag-filter matches.
          matchedDay: "bg-yellow-100/70 dark:bg-yellow-900/30",
          hasData:
            "after:absolute after:bottom-1 after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-slate-500 after:content-['']",
          meltdownDay: "ring-2 ring-orange-400/70",
          clinicDay: "ring-2 ring-rose-400/70",
          holidayDay: "ring-2 ring-yellow-400/70",
          // Phase 5 — blue checkmark ring for multi-select.
          bulkSelected:
            "ring-2 ring-blue-500 bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-100",
        }}
        onDayClick={(date, _modifiers, e) => {
          const y = date.getFullYear();
          const m = String(date.getMonth() + 1).padStart(2, "0");
          const d = String(date.getDate()).padStart(2, "0");
          const iso = `${y}-${m}-${d}`;
          // Mobile-friendly select-mode: when the visible toggle is ON, a
          // tap toggles selection instead of opening the day drawer. Shift-
          // click still works as a desktop shortcut to enter select mode.
          if (selectMode && onLongPressDay) {
            onLongPressDay(iso);
            return;
          }
          if (e?.shiftKey && onLongPressDay) {
            onLongPressDay(iso);
            return;
          }
          onPickDay(iso);
        }}
        className="mx-auto w-full"
        aria-label={i18n.language === "de" ? "Kalender" : "Calendar"}
      />
    </div>
  );
}

