import { useMemo, type ReactNode } from "react";
import { BatteryCharging, Waves } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  TIDE_EXAMPLE_DAYS,
  TIDE_EXAMPLE_START_CHARGE,
  projectTideExampleDay,
  tideExampleRows,
  tideExampleChartPoints,
  type TideExampleVariant,
} from "@elija-os/core/energy/tideExampleDays";
import { ENERGY_STEP_V2_GLYPH, energyStepV2FromDelta } from "@elija-os/core/energy/energyModelV2";

import { TIDE_EXAMPLE_IMAGE } from "@/lib/energy/tideExampleVisual";
import { cn } from "@/lib/utils";

const VARIANTS: TideExampleVariant[] = ["birthdayPacked", "birthdayBuffered"];
const CHART = { left: 66, right: 770, top: 24, bottom: 226, minTime: 600, maxTime: 750 } as const;

export function TideBirthdayComparison() {
  const { t } = useTranslation(["planner"]);
  const results = useMemo(() => Object.fromEntries(VARIANTS.map((variant) => [variant, projectTideExampleDay(variant)])) as Record<TideExampleVariant, ReturnType<typeof projectTideExampleDay>>, []);
  const x = (minutes: number) => CHART.left + ((minutes - CHART.minTime) / (CHART.maxTime - CHART.minTime)) * (CHART.right - CHART.left);
  const y = (charge: number) => CHART.bottom - (charge / 100) * (CHART.bottom - CHART.top);
  const pathFor = (variant: TideExampleVariant) => {
    const points = tideExampleChartPoints(variant);
    let previousCharge = TIDE_EXAMPLE_START_CHARGE;
    return points.map((point, index) => {
      const command = index === 0 ? "M" : point.kind === "start" ? `L${x(point.minutes)},${y(previousCharge)} L` : "L";
      if (point.kind === "end") previousCharge = point.charge;
      return `${command}${x(point.minutes)},${y(point.charge)}`;
    }).join(" ");
  };

  return (
    <section className="bg-tide-paper px-5 py-20 text-tide-ink sm:px-8 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <header className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-wide text-tide-paper-accent">{t("planner:tidePage.exampleEyebrow")}</p>
          <h2 className="mt-4 text-balance font-feature-display text-3xl font-bold leading-tight text-tide-ink sm:text-5xl">{t("planner:tidePage.exampleTitle")}</h2>
          <p className="mt-5 text-lg leading-relaxed text-tide-paper-muted">{t("planner:tidePage.exampleBody")}</p>
        </header>

        <div className="mt-12 overflow-hidden rounded-3xl border border-tide-paper-line bg-tide-paper-raised p-4 shadow-elevated sm:p-7">
          <div className="mb-5 flex flex-wrap gap-5 text-base font-semibold text-tide-paper-muted">
            {VARIANTS.map((variant) => <span key={variant} className="inline-flex items-center gap-2"><span className={cn("h-3 w-3 rounded-full", variant === "birthdayPacked" ? "bg-energy-low" : "bg-energy-full")} aria-hidden="true" />{t(`planner:tidePage.exampleVariants.${variant}.short`)}</span>)}
          </div>
          <div>
            <svg viewBox="0 0 800 270" role="img" aria-label={t("planner:tidePage.chartLabel")} className="h-auto w-full">
              {[0, 20, 40, 60, 80, 100].map((charge) => <g key={charge}><line x1={CHART.left} x2={CHART.right} y1={y(charge)} y2={y(charge)} className="stroke-tide-paper-line" strokeWidth="1" /><text x={CHART.left - 12} y={y(charge) + 5} textAnchor="end" className="fill-tide-paper-muted text-sm tabular-nums">{charge}%</text></g>)}
              {[600, 630, 660, 690, 720, 750].map((minutes) => <g key={minutes}><line x1={x(minutes)} x2={x(minutes)} y1={CHART.top} y2={CHART.bottom} className="stroke-tide-paper-line" strokeWidth="0.65" /><text x={x(minutes)} y="251" textAnchor="middle" className="fill-tide-paper-muted text-sm tabular-nums">{formatTime(minutes)}</text></g>)}
              {VARIANTS.map((variant) => <path key={variant} d={pathFor(variant)} fill="none" className={variant === "birthdayPacked" ? "stroke-energy-low" : "stroke-energy-full"} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />)}
              {VARIANTS.flatMap((variant) => tideExampleChartPoints(variant).filter((point) => point.kind === "end").map((point) => <circle key={`${variant}-${point.itemId}`} cx={x(point.minutes)} cy={y(point.charge)} r="5" className={variant === "birthdayPacked" ? "fill-energy-low" : "fill-energy-full"} />))}
            </svg>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-tide-paper-muted">{t("planner:tidePage.chartNote")}</p>
        </div>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
          {VARIANTS.map((variant) => {
            const result = results[variant];
            const items = TIDE_EXAMPLE_DAYS[variant];
            const rows = tideExampleRows(variant);
            return (
              <article key={variant} className="overflow-hidden rounded-3xl border border-tide-paper-line bg-tide-paper-raised shadow-elevated">
                <header className={cn("border-b border-tide-paper-line p-5 sm:p-6", variant === "birthdayPacked" ? "bg-energy-low/10" : "bg-energy-full/10")}>
                  <p className="text-xs font-bold uppercase tracking-wide text-tide-paper-accent">{t(`planner:tidePage.exampleVariants.${variant}.eyebrow`)}</p>
                  <h3 className="mt-2 font-feature-display text-2xl font-bold text-tide-ink">{t(`planner:tidePage.exampleVariants.${variant}.title`)}</h3>
                  <p className="mt-2 text-base leading-relaxed text-tide-paper-muted">{t(`planner:tidePage.exampleVariants.${variant}.body`)}</p>
                </header>
                <ol className="divide-y divide-tide-paper-line px-4 sm:px-5">
                  {rows.map((row, index) => {
                    const point = result.points[index];
                    const item = items[index];
                    if (!point) return null;
                    const image = TIDE_EXAMPLE_IMAGE[point.id];
                    return <li key={point.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-3 py-4">
                      <div className="feature-preview-fade h-[4.5rem] w-[4.5rem] overflow-hidden rounded-2xl bg-tide-paper"><img src={image} alt="" loading="lazy" width={1024} height={1024} className="h-full w-full object-cover" /></div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-tide-paper-muted">{formatTime(600 + index * 30)} · {t("planner:tidePage.minutes", { value: item?.durationMinutes ?? 30 })}</p>
                        <p className="mt-1 text-base font-bold text-tide-ink">{t(`planner:tidePage.exampleItems.${point.id}`)}</p>
                        <p className="mt-1 text-sm text-tide-paper-muted">{t(`planner:energy.modelV2.steps.${point.step}`)}</p>
                      </div>
                      <div className="text-right">
                        <span className={cn("inline-flex min-w-10 items-center justify-center rounded-full px-2 py-1 text-base font-bold", point.delta > 0 ? "value-energy-plus" : "value-energy-minus")} aria-label={t("planner:tidePage.bookingAria", { value: signed(point.delta) })}>{ENERGY_STEP_V2_GLYPH[energyStepV2FromDelta(point.delta)]}</span>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-tide-paper-muted">{signed(point.delta)}%</p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-tide-ink">{t("planner:tidePage.ledgerAfter", { value: row.charge })}</p>
                        {row.afterglowChange !== 0 ? <p className="mt-1 text-sm tabular-nums text-tide-paper-muted">{t("planner:tidePage.afterglowChange", { value: signed(row.afterglowChange) })}</p> : null}
                      </div>
                    </li>;
                  })}
                </ol>
                <dl className="grid grid-cols-2 gap-px border-t border-tide-paper-line bg-tide-paper-line">
                  <ResultMetric icon={<BatteryCharging className="h-5 w-5" aria-hidden="true" />} label={t("planner:tidePage.endCharge")} value={`${result.endCharge}%`} />
                  <ResultMetric icon={<Waves className="h-5 w-5" aria-hidden="true" />} label={t("planner:tidePage.afterglow")} value={`−${result.morningPenalty}%`} />
                </dl>
              </article>
            );
          })}
        </div>
        <p className="mt-6 max-w-4xl text-base leading-relaxed text-tide-paper-muted">{t("planner:tidePage.exampleBoundary")}</p>
      </div>
    </section>
  );
}

function ResultMetric({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <div className="bg-tide-paper-raised p-5"><dt className="flex items-center gap-2 text-sm text-tide-paper-muted">{icon}{label}</dt><dd className="mt-2 font-feature-display text-3xl font-bold tabular-nums text-tide-ink">{value}</dd></div>;
}

function formatTime(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function signed(value: number) {
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)}`;
}