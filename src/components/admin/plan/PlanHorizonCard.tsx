/**
 * "Vorausgeplant" — the Plan hub's opening box, kept short (PO 2026-11-19):
 * tomorrow and the day after as two big tiles, then one row "Anderen Tag
 * planen". That row opens a light drawer with the month calendar above
 * three tinted quick picks. Time reads as light: tomorrow = the
 * landing's mid blue, the day after = pastel blue, later days = ice.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { format, parseISO } from "date-fns";
import {
  CalendarPlus,
  Car,
  ChevronRight,
  Luggage,
  PartyPopper,
  School,
  Sun,
  TreePalm,
  type LucideIcon,
} from "lucide-react";

import { BearBrandMark } from "@/components/branding/BearBrandMark";
import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { LightDrawerCard, LightDrawerShell, lightHueClass, type LightHue } from "@/components/ui/light-drawer";
import { dateLocaleFor } from "@/lib/i18n/dateLocale";
import { cn } from "@/lib/utils";
import type { HorizonDay } from "@/server/planHorizon.server";

import { PLAN_PRESS, PlanHubRow, originOf } from "./PlanHubTiles";
import type { PlanDayTone } from "@/routes/admin.plan.day";

export type OpenPlanDay = {
  date: string;
  tone: PlanDayTone;
  origin: { x: number; y: number } | null;
};

const KIND_ICON: Record<string, LucideIcon> = {
  school: School,
  weekend: Sun,
  holiday_home: TreePalm,
  public_holiday: PartyPopper,
  holiday_trip: Luggage,
  holiday_transit: Car,
};
const KIND_HUE: Record<string, LightHue> = {
  school: "blue",
  weekend: "sun",
  holiday_home: "teal",
  public_holiday: "rose",
  holiday_trip: "violet",
  holiday_transit: "amber",
};

/** Kind key for icon + label: a public holiday reads as such, whatever the day type. */
export function horizonKindKey(day: Pick<HorizonDay, "kind" | "holidayKind">): string {
  if (
    day.holidayKind === "public_holiday" &&
    day.kind !== "holiday_trip" &&
    day.kind !== "holiday_transit"
  )
    return "public_holiday";
  return day.kind;
}

export function toneForOffset(offset: number): PlanDayTone {
  return offset === 1 ? "tomorrow" : offset === 2 ? "day2" : "later";
}

function DayTile({
  day,
  title,
  onOpen,
}: {
  day: HorizonDay;
  title: string;
  onOpen: (d: OpenPlanDay) => void;
}) {
  const { t, i18n } = useTranslation(["planner"]);
  const kind = horizonKindKey(day);
  const Icon = KIND_ICON[kind] ?? School;
  const tone = toneForOffset(day.offset);
  const date = format(parseISO(day.date), "EEE, d. MMM", { locale: dateLocaleFor(i18n.language) });
  const kindLabel =
    day.holidayName && kind === "public_holiday"
      ? day.holidayName
      : t(`planner:horizon.kind.${kind}`);
  const fill = day.itemCount
    ? t("planner:horizon.activities", { count: day.itemCount })
    : t("planner:horizon.empty");
  return (
    <Button
      variant="ghost"
      type="button"
      data-horizon-day={day.date}
      onClick={(e) => onOpen({ date: day.date, tone, origin: originOf(e.currentTarget) })}
      aria-label={`${title}, ${date}, ${kindLabel}, ${fill}${day.bearNote ? `, ${t("planner:horizon.bearNote")}` : ""}`}
      className={cn(
        "focus-ring relative flex h-auto min-h-[9.75rem] min-w-0 flex-col items-stretch justify-between whitespace-normal rounded-[22px] p-3.5 text-left",
        PLAN_PRESS,
        tone === "tomorrow" ? "plan-horizon-tile-tomorrow" : "plan-horizon-tile-day2",
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span
          className="plan-horizon-kind grid h-10 w-10 place-items-center rounded-xl"
          aria-hidden
        >
          <Icon className="h-5 w-5" />
        </span>
        {day.bearNote ? (
          <BearBrandMark size={32} shape="circle" outlined className="shrink-0" />
        ) : null}
      </span>
      <span className="min-w-0">
        {/* 21px keeps "Übermorgen" whole on a 375px phone; 24px from 400px up. */}
        <span className="block truncate text-[1.3125rem] font-bold leading-tight tracking-tight min-[400px]:text-2xl">
          {title}
        </span>
        <span className="mt-1 block truncate text-sm font-semibold">{date}</span>
        <span className="plan-horizon-tile-muted mt-0.5 block truncate text-sm">{kindLabel}</span>
        <span className="plan-horizon-tile-muted block truncate text-sm">{fill}</span>
      </span>
    </Button>
  );
}

function DayRow({ day, onOpen }: { day: HorizonDay; onOpen: (d: OpenPlanDay) => void }) {
  const { t, i18n } = useTranslation(["planner"]);
  const kind = horizonKindKey(day);
  const Icon = KIND_ICON[kind] ?? School;
  const title = format(parseISO(day.date), "EEEE, d. MMMM", {
    locale: dateLocaleFor(i18n.language),
  });
  const kindLabel =
    day.holidayName && kind === "public_holiday"
      ? day.holidayName
      : t(`planner:horizon.kind.${kind}`);
  const fill = day.itemCount
    ? t("planner:horizon.activities", { count: day.itemCount })
    : t("planner:horizon.emptyRow");
  return (
    <Button
      variant="ghost"
      type="button"
      data-horizon-day={day.date}
      onClick={(e) => onOpen({ date: day.date, tone: "later", origin: originOf(e.currentTarget) })}
      className={cn("focus-ring settings-hue-chip flex h-auto min-h-14 w-full justify-start gap-3 whitespace-normal rounded-2xl px-3 py-3 text-left transition-colors hover:brightness-105", lightHueClass(KIND_HUE[kind] ?? "blue"))}
    >
      <span
        aria-hidden
        className={cn(
          "settings-hue-chip grid h-11 w-11 shrink-0 place-items-center rounded-xl [&_svg]:h-[22px] [&_svg]:w-[22px]",
          lightHueClass(KIND_HUE[kind] ?? "blue"),
        )}
      >
        <Icon />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-foreground">{title}</span>
        <span className="mt-0.5 block text-sm text-foreground">
          {kindLabel} · {fill}
        </span>
      </span>
      {day.bearNote ? (
        <BearBrandMark size={32} shape="circle" outlined className="shrink-0" />
      ) : null}
      <ChevronRight className="h-5 w-5 shrink-0 text-slate-500" aria-hidden />
    </Button>
  );
}

/** "Anderen Tag planen": month calendar above three later-day quick picks. */
function OtherDayDrawer({
  open,
  onOpenChange,
  days,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  days: HorizonDay[];
  onPick: (d: OpenPlanDay) => void;
}) {
  const { t, i18n } = useTranslation(["planner"]);
  const minDate = (() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 1);
    return d;
  })();
  return (
    <LightDrawerShell
      open={open}
      onOpenChange={onOpenChange}
      hue="blue"
      icon={CalendarPlus}
      title={t("planner:horizon.otherDay")}
      description={t("planner:horizon.otherDaySubtitle")}
    >
      <LightDrawerCard eyebrow={t("planner:horizon.calendar")}>
        <div className="flex justify-center" data-other-day-calendar="">
          <Calendar
            mode="single"
            locale={dateLocaleFor(i18n.language)}
            onSelect={(d) => {
              if (!d) return;
              onPick({ date: format(d, "yyyy-MM-dd"), tone: "later", origin: null });
            }}
            disabled={(d) => d < minDate}
            className="pointer-events-auto p-1"
          />
        </div>
      </LightDrawerCard>
      {days.length ? (
        <LightDrawerCard eyebrow={t("planner:horizon.nextDays")} className="!p-3 [&>.agent-detail-eyebrow]:px-2">
          <div className="grid gap-2" data-other-day-quick="">
            {days.slice(0, 3).map((d) => (
              <DayRow key={d.date} day={d} onOpen={onPick} />
            ))}
          </div>
        </LightDrawerCard>
      ) : null}
    </LightDrawerShell>
  );
}

export function PlanHorizonCard({
  days,
  autoPrepare = true,
  newFamily = false,
  onOpenDay,
}: {
  days: HorizonDay[] | null;
  /** Family switch "prepare days automatically"; off = the parent fills days. */
  autoPrepare?: boolean;
  /** No templates yet: the bear explains that planning by hand teaches it. */
  newFamily?: boolean;
  onOpenDay: (d: OpenPlanDay) => void;
}) {
  const { t } = useTranslation(["planner"]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerOrigin, setPickerOrigin] = useState<{ x: number; y: number } | null>(null);
  const tomorrow = days?.find((d) => d.offset === 1) ?? null;
  const day2 = days?.find((d) => d.offset === 2) ?? null;
  // The days after the two tiles live in the "other day" drawer, not here.
  const later = (days ?? []).filter((d) => d.offset > 2);

  return (
    <section
      className="settings-card-surface rounded-3xl p-3"
      aria-labelledby="plan-horizon-title"
      data-plan-horizon=""
    >
      <header className="flex items-start justify-between gap-3 px-1 pb-3 pt-1">
        <div className="min-w-0">
          <h2 id="plan-horizon-title" className="text-xl font-bold tracking-tight text-slate-900">
            {t("planner:horizon.title")}
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            {t(autoPrepare ? "planner:horizon.subtitle" : "planner:horizon.subtitleManual")}
          </p>
        </div>
        <span
          className={cn(
            "mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide",
            autoPrepare
              ? "plan-horizon-auto-pill"
              : "border border-slate-300 bg-slate-100 text-slate-700",
          )}
        >
          {t(autoPrepare ? "planner:horizon.auto" : "planner:horizon.manual")}
        </span>
      </header>

      {newFamily ? (
        <div className="mb-3 flex items-end gap-2">
          <BearPersonaAvatar size={44} shape="circle" outlined className="mb-1 shrink-0" />
          <p className="bubble-bear-update bubble-bear-update-title min-w-0 chat-bubble p-3 text-base leading-relaxed">{t("planner:horizon.newFamily")}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5">
        {tomorrow && day2 ? (
          <>
            <DayTile day={tomorrow} title={t("planner:horizon.tomorrow")} onOpen={onOpenDay} />
            <DayTile day={day2} title={t("planner:horizon.dayAfter")} onOpen={onOpenDay} />
          </>
        ) : (
          <>
            <span
              className="plan-horizon-tile-tomorrow min-h-[9.75rem] animate-pulse rounded-[22px]"
              aria-hidden
            />
            <span
              className="plan-horizon-tile-day2 min-h-[9.75rem] animate-pulse rounded-[22px]"
              aria-hidden
            />
          </>
        )}
      </div>

      <div className="mt-2">
        <PlanHubRow
          icon={CalendarPlus}
          hue="slate"
          dataAttr="other-day"
          title={t("planner:horizon.otherDay")}
          subtitle={t("planner:horizon.otherDayHint")}
          onClick={(e) => {
            setPickerOrigin(originOf(e.currentTarget));
            setPickerOpen(true);
          }}
        />
      </div>

      {/* Mobile-first rule: every picker lives in a drawer, never a popover. */}
      <OtherDayDrawer
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        days={later}
        onPick={(d) => {
          setPickerOpen(false);
          onOpenDay({ ...d, origin: d.origin ?? pickerOrigin });
        }}
      />
    </section>
  );
}
