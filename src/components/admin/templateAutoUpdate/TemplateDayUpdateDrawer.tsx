/**
 * Day review: what the bear did to THIS day's template — nothing about the
 * other templates (PO 2026-11-19). Hop to today / tomorrow / the day after
 * from the top; the full review of all templates sits in its own box below
 * and opens as a second drawer in the same design.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, LayoutList, RefreshCcw, Shuffle } from "lucide-react";

import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";
import { LightDrawerShell } from "@/components/ui/light-drawer";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { resolveDayUpdateStatus } from "@elija-os/core/planner/autoUpdateDayRefresh";
import { AUTO_UPDATE_THRESHOLDS } from "@elija-os/core/planner/templateAutoUpdate";
import { format, parseISO } from "date-fns";
import { dateLocaleFor } from "@/lib/i18n/dateLocale";
import type { DayAutoUpdateStatus } from "@/server/templateAutoUpdate.server";

import { STATUS_ICON, dayEyebrow, dayLabel, dayStatusCopy, recentSinceFor } from "./dayStatusCopy";
import { EntryCard, TemplateAutoUpdateDrawer, TemplateSequenceCard, changeList } from "./TemplateAutoUpdateDrawer";
import { useDayAutoUpdateStatus } from "./useDayAutoUpdateStatus";
import { DayAdjustDrawer } from "./DayAdjustDrawer";

export function TemplateDayUpdateDrawer({ open, onOpenChange, planDate }: { open: boolean; onOpenChange: (open: boolean) => void; planDate: string }) {
  const { t, i18n } = useTranslation(["planner"]);
  const [focusDate, setFocusDate] = useState(planDate);
  const [allOpen, setAllOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  useEffect(() => {
    if (open) setFocusDate(planDate);
  }, [open, planDate]);
  const { state, status, revert, accept, dismiss, acknowledge } = useDayAutoUpdateStatus(open ? focusDate : null);
  // Retain navigation only; another day's facts, intro and actions never linger.
  const [shown, setShown] = useState<DayAutoUpdateStatus | null>(null);
  useEffect(() => {
    if (status) setShown(status);
  }, [status]);
  const current = status?.planDate === focusDate ? status : null;
  const navigation = current ?? shown;

  const entries = state?.entries ?? [];
  const resolved = current
    ? resolveDayUpdateStatus({
        placement: "live",
        entries,
        mark: current.mark,
        templateId: current.templateId,
        mode: current.mode,
        daysSeen: current.daysSeen,
        minDays: current.minDays,
        recentSince: recentSinceFor(current.planDate),
      })
    : null;
  const dayEntries = resolved?.entries ?? [];
  const insight = current?.templateId ? state?.insights.find((i) => i.templateId === current.templateId) : undefined;
  const templateCount = new Set([...(state?.insights ?? []).map((i) => i.templateId), ...entries.map((e) => e.templateId)]).size;
  const unseenAll = entries.filter((e) => (e.status === "applied" || e.status === "proposed") && !e.seenAt);

  const days = navigation
    ? [...navigation.horizon.map((d) => d.date), ...(navigation.horizon.some((d) => d.date === planDate) ? [] : [planDate])]
    : [];
  const hasNews = (date: string) => {
    const d = navigation?.horizon.find((h) => h.date === date);
    if (!d) return false;
    return Boolean(resolveDayUpdateStatus({ placement: "plan", entries, mark: d.mark, templateId: d.templateId, mode: navigation?.mode ?? "standard", daysSeen: 0, minDays: 0 }));
  };

  const newest = dayEntries[0];
  const intro = !current || !resolved
    ? t("planner:autoUpdate.sequence.loading")
    : newest && (resolved.kind === "updated" || resolved.kind === "proposal" || resolved.kind === "updatedSeen" || resolved.kind === "recent")
      ? t(newest.status === "proposed" ? "planner:autoUpdate.introProposal" : "planner:autoUpdate.introChanges", { name: newest.templateName, changes: changeList(newest, t, i18n.language), days: newest.daysSeen })
      : dayStatusCopy(resolved.kind, current, t, i18n.language, []).title;
  const Icon = resolved ? STATUS_ICON[resolved.kind] : RefreshCcw;

  return (
    <>
      <LightDrawerShell
        open={open}
        onOpenChange={(v) => {
          const unseen = dayEntries.filter((e) => (e.status === "applied" || e.status === "proposed") && !e.seenAt);
          if (!v && unseen.length) void acknowledge(unseen.map((e) => e.id));
          onOpenChange(v);
        }}
        hue="amber"
        icon={RefreshCcw}
        title={t("planner:autoUpdate.brainCard")}
        description={current?.templateName ? t("planner:autoUpdate.day.drawerSubtitle", { name: current.templateName }) : t("planner:autoUpdate.day.drawerSubtitleNone")}
      >
        {days.length > 1 ? (
          <div className="grid gap-1 rounded-full bg-amber-50 p-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} role="tablist" aria-label={t("planner:autoUpdate.day.switchAria")}>
            {days.map((date) => (
              <Button
                variant="ghost"
                key={date}
                type="button"
                role="tab"
                aria-selected={focusDate === date}
                onClick={() => setFocusDate(date)}
                className={cn(
                  "relative inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 truncate rounded-full px-2 text-base font-semibold",
                  focusDate === date ? "bg-white text-slate-900 shadow-sm" : "text-amber-900",
                )}
              >
                <span className="truncate">{navigation ? dayLabel(date, navigation.today, t, i18n.language, { short: true }) : date}</span>
                {hasNews(date) ? <span aria-label={t("planner:autoUpdate.day.newsAria")} className="h-2 w-2 shrink-0 rounded-full bg-amber-600" /> : null}
              </Button>
            ))}
          </div>
        ) : null}

        <div className="space-y-4" aria-busy={!current} data-day-review-date={current?.planDate ?? focusDate}>
          {!current ? <RefreshCcw className="h-5 w-5 animate-spin text-amber-800 motion-reduce:animate-none" aria-hidden /> : null}
          {current ? (
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800">
              <Icon className="h-4 w-4" aria-hidden />
              {dayEyebrow(current, t, i18n.language)}
            </p>
          ) : null}
          <div className="flex items-end gap-2">
            <BearPersonaAvatar size={44} shape="circle" outlined className="mb-1 shrink-0" />
            <p className="bubble-bear-update bubble-bear-update-title chat-bubble p-3 text-base leading-relaxed">{intro}</p>
          </div>

          {navigation && focusDate === navigation.today ? (
            <Button
              variant="ghost"
              type="button"
              data-day-adjust-open
              onClick={() => setAdjustOpen(true)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-base font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Shuffle className="h-4 w-4" aria-hidden />
              {t("planner:dayAdjust.open")}
            </Button>
          ) : null}

          {current?.templateId && current.mode !== "off" ? <DayFacts status={current} /> : null}

          {dayEntries.map((e) => (
            <EntryCard key={e.id} entry={e} onRevert={() => revert(e.id)} onAccept={() => accept(e.id)} onDismiss={() => dismiss(e.id)} />
          ))}

          {insight ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">{t("planner:autoUpdate.day.orderTitle")}</p>
              <TemplateSequenceCard insight={insight} />
            </div>
          ) : null}
        </div>

        <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-900">
              <LayoutList className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-slate-900">{t("planner:autoUpdate.day.allTitle")}</h3>
              <p className="mt-0.5 text-sm leading-snug text-slate-700">
                {t("planner:autoUpdate.day.allBody", { count: templateCount })}
                {unseenAll.length ? ` · ${t("planner:autoUpdate.brainCardNew", { count: unseenAll.length })}` : ""}
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            type="button"
            onClick={() => setAllOpen(true)}
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-4 text-base font-semibold text-amber-900 hover:bg-amber-100"
          >
            {t("planner:autoUpdate.day.allButton")}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Button>
        </section>
        {/* Inside the day drawer's tree: the stacked drawer needs its context. */}
        <TemplateAutoUpdateDrawer open={allOpen} onOpenChange={setAllOpen} nested />
        {navigation ? <DayAdjustDrawer open={adjustOpen} onOpenChange={setAdjustOpen} planDate={navigation.today} nested /> : null}
      </LightDrawerShell>
    </>
  );
}

/** Honest numbers behind the sentence: which days were compared, how closely, which rule. */
function DayFacts({ status }: { status: DayAutoUpdateStatus }) {
  const { t, i18n } = useTranslation(["planner"]);
  const th = AUTO_UPDATE_THRESHOLDS[status.mode === "off" ? "standard" : status.mode];
  const facts: { label: string; value: string }[] = [
    { label: t("planner:autoUpdate.day.facts.compared"), value: t("planner:autoUpdate.day.facts.comparedValue", { count: status.daysSeen }) },
    ...(status.adherence !== null
      ? [{ label: t("planner:autoUpdate.day.facts.adherence"), value: `${Math.round(status.adherence * 100)} %` }]
      : []),
    ...(status.oldestDate
      ? [{ label: t("planner:autoUpdate.day.facts.since"), value: format(parseISO(status.oldestDate), "d. MMM", { locale: dateLocaleFor(i18n.language) }) }]
      : []),
    { label: t("planner:autoUpdate.day.facts.rule"), value: t("planner:autoUpdate.day.facts.ruleValue", { days: th.minDays, share: Math.round(th.minShare * 100) }) },
  ];
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm" data-day-facts="">
      <dl className="grid grid-cols-2 gap-2">
        {facts.map((f) => (
          <div key={f.label} className="rounded-2xl bg-amber-50 px-3 py-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-amber-800">{f.label}</dt>
            <dd className="mt-0.5 text-base font-semibold text-slate-900">{f.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm leading-relaxed text-slate-700">
        {status.reachedBack && status.oldestDate
          ? t("planner:autoUpdate.day.facts.reachedBack", { date: format(parseISO(status.oldestDate), "d. MMMM", { locale: dateLocaleFor(i18n.language) }) })
          : t("planner:autoUpdate.howArchetype")}
      </p>
    </section>
  );
}
