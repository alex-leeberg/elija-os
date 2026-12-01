/**
 * What the bear says about one day's template — one wording for the Live
 * line, the plan note and the day review drawer, so they never disagree.
 */
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import type { TFunction } from "i18next";
import {
  CalendarOff,
  CheckCircle2,
  History,
  MessageCircleQuestion,
  PowerOff,
  RefreshCcw,
  Sprout,
  Undo2,
  type LucideIcon,
} from "lucide-react";

import { dateLocaleFor } from "@/lib/i18n/dateLocale";
import { berlinMinutesOfDay } from "@/lib/time/berlinNow";
import type { DayUpdateStatusKind } from "@elija-os/core/planner/autoUpdateDayRefresh";
import type { DayAutoUpdateStatus } from "@/server/templateAutoUpdate.server";

export const STATUS_ICON: Record<DayUpdateStatusKind, LucideIcon> = {
  updated: RefreshCcw,
  proposal: MessageCircleQuestion,
  updatedSeen: RefreshCcw,
  recent: History,
  reverted: Undo2,
  off: PowerOff,
  noTemplate: CalendarOff,
  learning: Sprout,
  stable: CheckCircle2,
};

export function dayOffset(status: Pick<DayAutoUpdateStatus, "planDate" | "today">): number {
  return differenceInCalendarDays(parseISO(status.planDate), parseISO(status.today));
}

/** "Heute" / "Morgen" / "Übermorgen" / "Sa., 21. Nov." — `short` (tabs): "Samstag" from day 2 on. */
export function dayLabel(date: string, today: string, t: TFunction, language: string, opts?: { short?: boolean }): string {
  const offset = differenceInCalendarDays(parseISO(date), parseISO(today));
  if (offset === 0) return t("planner:autoUpdate.day.today");
  if (offset === 1) return t("planner:horizon.tomorrow");
  if (opts?.short && offset >= 2 && offset < 7) return format(parseISO(date), "EEEE", { locale: dateLocaleFor(language) });
  if (offset === 2) return t("planner:horizon.dayAfter");
  return format(parseISO(date), "EEE, d. MMM", { locale: dateLocaleFor(language) });
}

/** Applied changes since then still count as "recently adjusted" (Live + day review). */
export function recentSinceFor(planDate: string): string {
  const d = parseISO(planDate);
  d.setDate(d.getDate() - RECENT_DAYS);
  return d.toISOString();
}
const RECENT_DAYS = 14;

function forDay(status: DayAutoUpdateStatus, t: TFunction, language: string): string {
  const offset = dayOffset(status);
  if (offset === 0) return t("planner:autoUpdate.day.forToday");
  if (offset === 1) return t("planner:autoUpdate.day.forTomorrow");
  if (offset === 2) return t("planner:autoUpdate.day.forDay2");
  return t("planner:autoUpdate.day.forDate", {
    date: format(parseISO(status.planDate), "EEEE, d. MMMM", { locale: dateLocaleFor(language) }),
  });
}

function greeting(t: TFunction): string {
  const hour = Math.floor(berlinMinutesOfDay() / 60);
  return t(hour < 11 ? "planner:autoUpdate.day.greetMorning" : hour < 18 ? "planner:autoUpdate.day.greetDay" : "planner:autoUpdate.day.greetEvening");
}

/** Eyebrow: "Heute · Donnerstag · Schultag" (Live drops "Heute" — it sits under Now). */
export function dayEyebrow(status: DayAutoUpdateStatus, t: TFunction, language: string, opts?: { withDay?: boolean }): string {
  const weekday = format(parseISO(status.planDate), "EEEE", { locale: dateLocaleFor(language) });
  const parts = [weekday, t(`planner:horizon.kind.${status.kind}`)];
  if (opts?.withDay !== false) parts.unshift(dayLabel(status.planDate, status.today, t, language));
  return parts.filter((part, idx, all) => all.indexOf(part) === idx).join(" · ");
}

export type DayStatusCopy = { title: string; chip: string };

export function dayStatusCopy(
  kind: DayUpdateStatusKind,
  status: DayAutoUpdateStatus,
  t: TFunction,
  language: string,
  names: string[],
  latestAt?: string | null,
): DayStatusCopy {
  const name = names[0] ?? status.templateName ?? "";
  const live = dayOffset(status) === 0;
  // Greeting only when there is news — the calm line stays short.
  const hello = live ? `${greeting(t)} ` : "";
  const chip = t(`planner:autoUpdate.day.chip.${kind}`);
  switch (kind) {
    case "updated":
      return { chip, title: hello + t("planner:autoUpdate.day.updated", { forDay: forDay(status, t, language), name }) };
    case "proposal":
      return { chip, title: hello + t("planner:autoUpdate.day.proposal", { forDay: forDay(status, t, language), name }) };
    case "updatedSeen":
      return { chip, title: t("planner:autoUpdate.day.updatedSeen", { name, forDay: forDay(status, t, language) }) };
    case "reverted":
      return { chip, title: t("planner:autoUpdate.day.reverted", { name }) };
    case "recent":
      return {
        chip,
        title: t("planner:autoUpdate.day.recent", {
          date: latestAt ? format(new Date(latestAt), "d. MMM", { locale: dateLocaleFor(language) }) : "",
        }),
      };
    case "off":
      return { chip, title: t("planner:autoUpdate.day.off") };
    case "noTemplate":
      return { chip, title: t("planner:autoUpdate.day.noTemplate") };
    case "learning":
      return {
        chip,
        title: status.daysSeen
          ? t("planner:autoUpdate.day.learning", { count: status.daysSeen, needed: status.minDays, name })
          : t("planner:autoUpdate.day.learningNone", { needed: status.minDays, name }),
      };
    case "stable":
    default:
      return { chip, title: t("planner:autoUpdate.day.stable", { count: status.daysSeen, name }) };
  }
}
