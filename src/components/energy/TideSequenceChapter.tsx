/**
 * TideSequenceChapter — "Same activities, different order": the order rule of
 * the Tide Model, rendered from the shared document so the article, overlay,
 * copied prose and the A4 PDF tell the same story with the same numbers.
 */
import { Fragment, type ReactNode } from "react";
import { AlertTriangle, BatteryCharging, Check, Eye, Route, Sprout, Waves, Zap } from "lucide-react";
import { useTranslation } from "react-i18next";

import { StudyPreviewPill } from "@/components/science/StudyPreviewPill";
import type { TideSequenceDocument } from "@/lib/energy/tideDocument";
import { TIDE_EXAMPLE_IMAGE } from "@/lib/energy/tideExampleVisual";
import { openStudyOverlay } from "@/lib/science/studyOverlayStore";
import { cn } from "@/lib/utils";

const CHART = { left: 70, right: 770, top: 26, bottom: 236 } as const;
const LEARN_ICONS = [Eye, Route, Sprout, BatteryCharging] as const;

export function TideSequenceChapter({ chapter, surface }: { chapter: TideSequenceDocument; surface: "standalone" | "overlay" }) {
  const { t } = useTranslation(["planner"]);
  const x = (index: number) => CHART.left + (index / 4) * (CHART.right - CHART.left);
  const y = (charge: number) => CHART.bottom - (charge / 100) * (CHART.bottom - CHART.top);
  const floorY = y(chapter.floor);

  return (
    <section id="reihenfolge" data-tide-section="sequence" className="tide-sequence-section scroll-mt-20 bg-tide-deep px-5 py-20 text-tide-foreground sm:px-8 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <header className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-wide text-tide-accent">{chapter.eyebrow}</p>
          <h2 className="mt-4 text-balance font-feature-display text-3xl font-bold leading-tight text-tide-foreground sm:text-5xl">{chapter.title}</h2>
          <p className="mt-5 text-lg leading-relaxed text-tide-muted">{chapter.body}</p>
        </header>
        <p className="mt-10 flex items-center gap-3 font-feature-display text-2xl font-bold text-tide-accent sm:text-4xl">
          <Waves className="h-8 w-8 shrink-0" aria-hidden="true" />
          {chapter.quote}
        </p>

        <figure className="mt-10 rounded-3xl border border-tide-line bg-tide-glass p-4 backdrop-blur-xl sm:p-7">
          <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2 text-base font-semibold text-tide-muted">
            {chapter.variants.map((variant) => (
              <span key={variant.variant} className="inline-flex items-center gap-2">
                <span className={cn("h-3 w-3 rounded-full", variant.tips ? "bg-energy-low" : "bg-energy-full")} aria-hidden="true" />
                {variant.short}
              </span>
            ))}
            <span className="inline-flex items-center gap-2">
              <span className="h-0 w-5 border-t-2 border-dashed border-tide-accent" aria-hidden="true" />
              {chapter.floorLabel}
            </span>
          </div>
          <svg viewBox="0 0 800 290" role="img" aria-label={chapter.chartLabel} className="h-auto w-full">
            <rect x={CHART.left} y={floorY} width={CHART.right - CHART.left} height={CHART.bottom - floorY} className="fill-energy-low/10" />
            {[0, 50, 100].map((charge) => (
              <g key={charge}>
                <line x1={CHART.left} x2={CHART.right} y1={y(charge)} y2={y(charge)} className="stroke-tide-line" strokeWidth="1" />
                <text x={CHART.left - 12} y={y(charge) + 7} textAnchor="end" className="fill-tide-muted text-[1.5rem] tabular-nums sm:text-[0.85rem]">{charge}%</text>
              </g>
            ))}
            <line x1={CHART.left} x2={CHART.right} y1={floorY} y2={floorY} className="stroke-tide-accent" strokeWidth="2.5" strokeDasharray="10 8" />
            {[0, 1, 2, 3, 4].map((index) => (
              <text key={index} x={x(index)} y="276" textAnchor="middle" className="fill-tide-muted text-[1.5rem] font-semibold tabular-nums sm:text-[0.85rem]">
                {index === 0 ? chapter.startShort : index}
              </text>
            ))}
            {chapter.variants.map((variant) => {
              const charges = [chapter.startCharge, ...variant.steps.map((step) => step.charge)];
              return (
                <g key={variant.variant}>
                  <polyline points={charges.map((charge, index) => `${x(index)},${y(charge)}`).join(" ")} fill="none" className={variant.tips ? "stroke-energy-low" : "stroke-energy-full"} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
                  {charges.map((charge, index) => <circle key={index} cx={x(index)} cy={y(charge)} r="7" className={variant.tips ? "fill-energy-low" : "fill-energy-full"} />)}
                </g>
              );
            })}
            {chapter.variants.map((variant) => {
              const index = variant.steps.findIndex((step) => step.tipping);
              if (index < 0) return null;
              const step = variant.steps[index];
              return (
                <g key={`${variant.variant}-tip`}>
                  <circle cx={x(index + 1)} cy={y(step.charge)} r="15" fill="none" className="stroke-energy-low" strokeWidth="3" />
                  <text x={x(index + 1)} y={y(step.charge) + 40} textAnchor="middle" className="fill-tide-foreground text-[1.75rem] font-bold tabular-nums sm:text-[1.1rem]">{step.charge}%</text>
                </g>
              );
            })}
          </svg>
          <figcaption className="mt-3 text-base leading-relaxed text-tide-muted">{chapter.same}</figcaption>
        </figure>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
          {chapter.variants.map((variant) => (
            <article key={variant.variant} className="overflow-hidden rounded-3xl border border-tide-line bg-tide-glass backdrop-blur-xl">
              <header className={cn("border-b border-tide-line p-5 sm:p-6", variant.tips ? "bg-energy-low/15" : "bg-energy-full/15")}>
                <p className="text-xs font-bold uppercase tracking-wide text-tide-accent">{variant.short}</p>
                <h3 className="mt-2 font-feature-display text-2xl font-bold text-tide-foreground">{variant.title}</h3>
                <p className="mt-2 text-base leading-relaxed text-tide-muted">{variant.body}</p>
              </header>
              <ol className="px-4 py-2 sm:px-5">
                {variant.steps.map((step) => (
                  <Fragment key={step.id}>
                    <li className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3 py-3">
                      <div className="h-16 w-16 overflow-hidden rounded-2xl bg-tide-paper">
                        <img src={TIDE_EXAMPLE_IMAGE[step.id]} alt="" loading="lazy" width={1024} height={1024} className="h-full w-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-base font-bold leading-snug text-tide-foreground [overflow-wrap:anywhere]">{step.label}</p>
                        <p className="mt-0.5 text-sm text-tide-muted">{chapter.minutesLabel(step.minutes)} · {t(`planner:energy.modelV2.steps.${step.step}`)}</p>
                      </div>
                      <div className="text-right">
                        <span className={cn("inline-flex min-w-10 items-center justify-center rounded-full px-2 py-1 text-base font-bold", step.delta > 0 ? "value-energy-plus" : step.delta < 0 ? "value-energy-minus" : "bg-tide-line text-tide-foreground")} aria-hidden="true">{step.glyph}</span>
                        <p className={cn("mt-1 text-base font-bold tabular-nums", step.charge < chapter.floor ? "text-energy-low" : "text-tide-foreground")}>{step.charge}%</p>
                      </div>
                    </li>
                    {step.next ? <Connector kind={step.next} label={step.next === "pinch" ? chapter.pinch : chapter.bridge} /> : null}
                  </Fragment>
                ))}
              </ol>
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-tide-line p-5">
                <p className="text-base font-semibold tabular-nums text-tide-foreground">{variant.troughLabel}</p>
                <StatusPill tips={variant.tips}>{variant.status}</StatusPill>
              </footer>
            </article>
          ))}
        </div>
        <p className="mt-6 max-w-4xl text-base leading-relaxed text-tide-muted">{chapter.boundary}</p>

        <div className="mt-20">
          <header className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-wide text-tide-accent">{chapter.learn.eyebrow}</p>
            <h3 className="mt-4 text-balance font-feature-display text-3xl font-bold leading-tight text-tide-foreground sm:text-4xl">{chapter.learn.title}</h3>
            <p className="mt-4 text-lg leading-relaxed text-tide-muted">{chapter.learn.body}</p>
          </header>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {chapter.learn.steps.map((item, index) => {
              const Icon = LEARN_ICONS[index] ?? Check;
              return (
                <li key={item.title} className="rounded-3xl border border-tide-line bg-tide-glass p-5 backdrop-blur-xl">
                  <div className="flex items-center justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-full bg-tide-accent text-tide-ink"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                    <span className="font-display text-2xl font-semibold text-tide-accent">{String(index + 1).padStart(2, "0")}</span>
                  </div>
                  <p className="mt-5 text-lg font-bold text-tide-foreground">{item.title}</p>
                  <p className="mt-2 text-base leading-relaxed text-tide-muted">{item.body}</p>
                </li>
              );
            })}
          </ol>
          <div className="mt-10 rounded-3xl border border-tide-line p-5 sm:p-6">
            <p className="max-w-3xl text-base leading-relaxed text-tide-muted">{chapter.scienceNote}</p>
            {chapter.studies.length ? (
              <div className="mt-5 flex flex-wrap gap-3">
                {chapter.studies.map((study) => (
                  <StudyPreviewPill key={study.slug} title={study.title} coverUrl={study.coverImageUrl} studySlug={study.slug} meta={[study.journal, study.year].filter(Boolean).join(" · ")} tooltipEyebrow={t("planner:tidePage.studyEyebrow")} ariaLabel={t("planner:tidePage.openStudy", { title: study.title })} onOpen={() => openStudyOverlay(study.slug, surface === "overlay" ? "elevated" : "base", "tide-page")} className="max-w-full" />
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function Connector({ kind, label }: { kind: "pinch" | "bridge"; label: string }) {
  const Icon = kind === "pinch" ? Zap : Waves;
  return (
    <li aria-hidden="true" className="flex items-center gap-3 py-0.5 pl-6">
      <span className={cn("h-6 w-0.5 rounded-full", kind === "pinch" ? "bg-energy-low" : "bg-energy-full")} />
      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold text-tide-foreground", kind === "pinch" ? "bg-energy-low/25" : "bg-energy-full/25")}>
        <Icon className="h-4 w-4" />
        {label}
      </span>
    </li>
  );
}

function StatusPill({ tips, children }: { tips: boolean; children: ReactNode }) {
  const Icon = tips ? AlertTriangle : Check;
  return (
    <span className={cn("inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-bold", tips ? "value-energy-minus" : "value-energy-plus")}>
      <Icon className="h-5 w-5" aria-hidden="true" />
      {children}
    </span>
  );
}
