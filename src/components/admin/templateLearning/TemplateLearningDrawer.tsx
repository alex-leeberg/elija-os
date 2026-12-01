/**
 * "Vorlagen lernen" drawer: how the bear turns lived days into templates,
 * which weekdays are covered (own / learned / borrowed / open), the learned
 * templates and the "remember this day" action. Rule-based, no AI.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import {
  ArrowRight,
  BookmarkPlus,
  CalendarCheck2,
  ChevronDown,
  CircleDashed,
  Copy,
  LayoutTemplate,
  Sprout,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import { LightDrawerCard, LightDrawerShell } from "@/components/ui/light-drawer";
import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";
import { dateLocaleFor } from "@/lib/i18n/dateLocale";
import { cn } from "@/lib/utils";
import type { CoverStatus, TemplateLearningState } from "@/server/templateLearning.server";

import { useTemplateLearning } from "./useTemplateLearning";

const STATUS_ICON: Record<CoverStatus, typeof Sprout> = {
  own: UserRound,
  learned: Sprout,
  borrowed: Copy,
  none: CircleDashed,
};
const STATUS_CLASS: Record<CoverStatus, string> = {
  own: "learn-cell-own",
  learned: "learn-cell-learned",
  borrowed: "learn-cell-borrowed",
  none: "learn-cell-none",
};

function WeekGrid({ state }: { state: TemplateLearningState }) {
  const { t } = useTranslation(["planner"]);
  const rows: Array<{ key: "regular" | "holiday"; label: string }> = [
    { key: "regular", label: t("planner:learning.week.regular") },
    { key: "holiday", label: t("planner:learning.week.holiday") },
  ];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[4.5rem_repeat(7,minmax(0,1fr))] items-center gap-1.5">
        <span aria-hidden />
        {state.week.map((d) => (
          <span key={d.weekday} className="text-center text-sm font-semibold text-slate-700">
            {t(`planner:learning.weekdayShort.${d.weekday}`)}
          </span>
        ))}
        {rows.map((row) => (
          <div key={row.key} className="contents">
            <span className="text-sm font-semibold text-slate-800">{row.label}</span>
            {state.week.map((d) => {
              const cell = d[row.key];
              const Icon = STATUS_ICON[cell.status];
              const label = `${t(`planner:learning.weekdayLong.${d.weekday}`)}, ${row.label}: ${t(`planner:learning.status.${cell.status}`)}${cell.name ? ` (${cell.name})` : ""}`;
              return (
                <span
                  key={`${row.key}-${d.weekday}`}
                  role="img"
                  aria-label={label}
                  title={label}
                  className={cn(
                    "learn-cell grid aspect-square min-h-9 place-items-center rounded-xl",
                    STATUS_CLASS[cell.status],
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5">
        {(["own", "learned", "borrowed", "none"] as CoverStatus[]).map((s) => {
          const Icon = STATUS_ICON[s];
          return (
            <li key={s} className="flex items-center gap-2 text-sm text-slate-700">
              <span
                className={cn(
                  "learn-cell grid h-7 w-7 shrink-0 place-items-center rounded-lg",
                  STATUS_CLASS[s],
                )}
                aria-hidden
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
              {t(`planner:learning.status.${s}`)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function TemplateLearningDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, i18n } = useTranslation(["planner"]);
  const { state, setEnabled, learnFromDay } = useTemplateLearning(open);
  const [details, setDetails] = useState(false);
  const locale = dateLocaleFor(i18n.language);
  const day = (iso: string) => format(parseISO(iso), "EEE, d. MMM", { locale });

  const steps = [
    { icon: CalendarCheck2, text: t("planner:learning.flow.lived") },
    { icon: Sprout, text: t("planner:learning.flow.learn") },
    { icon: LayoutTemplate, text: t("planner:learning.flow.prepare") },
  ];

  return (
    <LightDrawerShell
      open={open}
      onOpenChange={onOpenChange}
      hue="green"
      icon={Sprout}
      title={t("planner:learning.title")}
      description={t("planner:learning.subtitle")}
    >
      <LightDrawerCard>
        <div className="flex items-end gap-2">
          <BearPersonaAvatar size={44} shape="circle" outlined className="mb-1 shrink-0" />
          <div className="bubble-bear-update min-w-0 space-y-2 chat-bubble p-3">
            <p className="bubble-bear-update-title text-base leading-relaxed">{t("planner:learning.intro")}</p>
            {state?.syntheticDemo ? <p className="bubble-bear-update-meta text-base leading-relaxed">{t("planner:learning.demoExample")}</p> : null}
          </div>
        </div>
        <ol
          className="mt-4 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-start gap-1.5"
          aria-label={t("planner:learning.flow.aria")}
        >
          {steps.map((s, i) => (
            <li key={i} className="contents">
              <span className="flex flex-col items-center gap-1.5 text-center">
                <span
                  className="light-drawer-chip grid h-12 w-12 place-items-center rounded-2xl"
                  aria-hidden
                >
                  <s.icon className="h-6 w-6" />
                </span>
                <span className="text-sm font-semibold leading-tight text-slate-800">{s.text}</span>
              </span>
              {i < steps.length - 1 ? (
                <ArrowRight className="mt-3.5 h-5 w-5 text-slate-500" aria-hidden />
              ) : null}
            </li>
          ))}
        </ol>
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {(["steps", "share", "noOverwrite", "variants"] as const).map((k) => (
            <li key={k} className="learn-rule-chip rounded-full px-3 py-1 text-sm font-semibold">
              {t(`planner:learning.rules.${k}`)}
            </li>
          ))}
        </ul>
      </LightDrawerCard>

      <LightDrawerCard eyebrow={t("planner:learning.statusEyebrow")}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-semibold text-slate-900">
              {state?.enabled ? t("planner:learning.enabled") : t("planner:learning.paused")}
            </p>
            <p className="mt-0.5 text-sm text-slate-700">
              {state
                ? t("planner:learning.livedDays", { count: state.livedDays })
                : t("planner:learning.loading")}
            </p>
          </div>
          <AsyncButton
            variant="outline"
            disabled={!state}
            onClick={() => setEnabled(!state?.enabled)}
            errorToast={t("planner:learning.toggleFailed")}
            className="min-h-11 shrink-0 rounded-full px-4"
          >
            {state?.enabled ? t("planner:learning.pause") : t("planner:learning.resume")}
          </AsyncButton>
        </div>
      </LightDrawerCard>

      {state ? (
        <LightDrawerCard eyebrow={t("planner:learning.weekEyebrow")}>
          <WeekGrid state={state} />
        </LightDrawerCard>
      ) : null}

      <LightDrawerCard eyebrow={t("planner:learning.learnedEyebrow")}>
        {state?.learned.length ? (
          <ul className="divide-y divide-slate-200">
            {state.learned.map((l) => (
              <li key={l.id} className="flex items-center gap-3 py-2.5">
                <span
                  className="learn-cell learn-cell-learned grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                  aria-hidden
                >
                  <Sprout className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-semibold text-slate-900">
                    {l.name}
                  </span>
                  <span className="block truncate text-sm text-slate-700">
                    {l.fromDate
                      ? t("planner:learning.learnedFrom", {
                          date: day(l.fromDate),
                          count: l.stepCount,
                        })
                      : t("planner:learning.steps", { count: l.stepCount })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-base text-slate-700">{t("planner:learning.noneYet")}</p>
        )}
        <Link
          to="/admin/plan/templates"
          onClick={() => onOpenChange(false)}
          className="focus-ring mt-3 inline-flex min-h-11 items-center gap-2 rounded-full px-1 text-base font-semibold text-sky-800"
        >
          <LayoutTemplate className="h-5 w-5" aria-hidden />
          {t("planner:learning.openTemplates")}
        </Link>
      </LightDrawerCard>

      {state?.lastLivedDay ? (
        <LightDrawerCard eyebrow={t("planner:learning.rememberEyebrow")}>
          <p className="text-base text-slate-800">
            {t("planner:learning.rememberText", {
              date: state.lastLivedDay.isToday ? t("planner:learning.today") : day(state.lastLivedDay.date),
              count: state.lastLivedDay.steps,
            })}
          </p>
          <AsyncButton
            className="learn-primary mt-3 min-h-11 rounded-full px-5 text-base font-semibold"
            onClick={async () => {
              const livedDay = state.lastLivedDay;
              if (!livedDay) return;
              const created = await learnFromDay(livedDay.date);
              toast.success(t("planner:learning.rememberDone", { name: created.name }));
            }}
            errorToast={(err) =>
              err instanceof Error && err.message.includes("too-few-steps")
                ? t("planner:learning.tooFewSteps")
                : t("planner:learning.rememberFailed")
            }
          >
            <BookmarkPlus className="mr-2 h-5 w-5" aria-hidden />
            {t("planner:learning.rememberCta")}
          </AsyncButton>
        </LightDrawerCard>
      ) : null}

      <LightDrawerCard>
        <Button
          variant="ghost"
          type="button"
          aria-expanded={details}
          onClick={() => setDetails((v) => !v)}
          className="focus-ring flex min-h-11 w-full items-center justify-between gap-3 text-left text-base font-semibold text-slate-900"
        >
          {t("planner:learning.detailsTitle")}
          <ChevronDown
            className={cn(
              "h-5 w-5 shrink-0 text-slate-600 transition-transform",
              details && "rotate-180",
            )}
            aria-hidden
          />
        </Button>
        {details ? (
          <div className="mt-2 space-y-2 text-base leading-relaxed text-slate-800">
            <p>{t("planner:learning.details.lived")}</p>
            <p>{t("planner:learning.details.variants")}</p>
            <p>{t("planner:learning.details.autoUpdate")}</p>
            <p>{t("planner:learning.details.safety")}</p>
          </div>
        ) : null}
      </LightDrawerCard>
    </LightDrawerShell>
  );
}
