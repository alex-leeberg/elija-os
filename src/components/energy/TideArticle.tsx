import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Waves, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { ENERGY_STEP_V2_DELTA, ENERGY_STEP_V2_GLYPH, ENERGY_STEP_V2_ORDER } from "@elija-os/core/energy/energyModelV2";
import { AFTER_BATTERY_EMOJI, AFTER_BATTERY_ORDER, START_FEEL_EMOJI, START_FEEL_ORDER, TRANSITION_COST, resolveTwoAxis, stepFromBattery } from "@elija-os/core/energy/twoAxisModel";
import { signedEnergyLabel } from "@elija-os/core/energy/impactScale";
import { projectTideExampleDay } from "@elija-os/core/energy/tideExampleDays";

import tideArtwork from "@/assets/gezeiten-model.jpeg.asset.json";
import { TideBirthdayComparison } from "@/components/energy/TideBirthdayComparison";
import { TideSequenceChapter } from "@/components/energy/TideSequenceChapter";
import { EnergyImpactChip } from "@/components/energy/EnergyImpactChip";
import { EnergyAccountPaneDot } from "@/components/energy/EnergyAccountDrawer";
import { StudyPreviewPill } from "@/components/science/StudyPreviewPill";
import { EnergySegmentBar } from "@/components/energy/EnergySegmentBar";
import { Button } from "@/components/ui/button";
import { openStudyOverlay, setStudyOverlaySurface } from "@/lib/science/studyOverlayStore";
import { cn } from "@/lib/utils";
import { ENERGY_WAVE_VISUAL } from "@/lib/energy/waveVisual";
import { buildTideDocument, TIDE_STUDY_ORDER } from "@/lib/energy/tideDocument";
import type { ScienceStudyPayload } from "@/server/science.server";

export function TideArticle({ studies, surface = "standalone", onClose }: { studies: ScienceStudyPayload[]; surface?: "standalone" | "overlay"; onClose?: () => void }) {
  const { t, i18n } = useTranslation(["planner"]);
  const locale = i18n.resolvedLanguage === "en" ? "en" : "de";
  const document = buildTideDocument(locale, studies);

  useEffect(() => setStudyOverlaySurface("public"), []);
  const curated = TIDE_STUDY_ORDER.map((slug) => studies.find((study) => study.slug === slug)).filter((study): study is ScienceStudyPayload => Boolean(study));
  const bufferedExample = projectTideExampleDay("birthdayBuffered");

  return (
    <article data-tide-article className="tide-article w-full bg-tide-deep font-feature-body text-tide-foreground">
      <section className="tide-hero relative min-h-[min(44rem,78dvh)] overflow-hidden sm:min-h-[min(52rem,88dvh)]">
        <img src={tideArtwork.url} alt={t("planner:tidePage.artAlt")} fetchPriority="high" className="tide-hero-art absolute inset-x-0 bottom-0 h-[128%] w-full object-cover object-[center_38%] sm:inset-0 sm:h-full" />
        <div className="tide-hero-fade absolute inset-0" aria-hidden="true" />
        <header className="relative z-10 mx-auto flex min-h-[min(44rem,78dvh)] max-w-6xl flex-col justify-end px-5 pb-10 pt-24 sm:min-h-[min(52rem,88dvh)] sm:px-8 sm:pb-20 sm:pt-36">
          <p className="text-xs font-bold uppercase tracking-wide text-tide-accent sm:text-sm">{document.hero.eyebrow}</p>
          <h1 className="mt-4 max-w-4xl text-balance font-feature-display text-4xl font-bold leading-[1.06] text-tide-foreground sm:text-6xl lg:text-7xl">{document.hero.title}</h1>
          <p className="mt-5 max-w-2xl text-lg font-medium leading-relaxed text-tide-muted sm:text-xl">{document.hero.lead}</p>
        </header>
      </section>

      <section className="px-5 py-20 sm:px-8 sm:py-28"><div className="mx-auto grid max-w-5xl gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
        <EditorialHeading eyebrow={document.wave.eyebrow} title={document.wave.title} body={document.wave.body} />
        <div className="space-y-5 border-l border-tide-line pl-6">{document.wave.beats.map((beat, index) => <div key={beat} className="grid grid-cols-[2rem_1fr] gap-3"><span className="font-display text-2xl font-semibold text-tide-accent">{index + 1}</span><p className="text-base leading-relaxed text-tide-muted">{beat}</p></div>)}</div>
      </div></section>

      <section className="bg-tide-paper px-5 py-20 text-tide-ink sm:px-8 sm:py-28"><div className="mx-auto max-w-5xl">
        <EditorialHeading eyebrow={document.paradox.eyebrow} title={document.paradox.title} body={document.paradox.body} light />
        <div className="mt-14 grid gap-px overflow-hidden rounded-3xl bg-tide-paper-line sm:grid-cols-2">{document.paradox.rules.map((rule, index) => <div key={rule} className="min-h-48 bg-tide-paper p-6 sm:p-8"><span className="font-display text-4xl font-semibold text-tide-paper-accent">0{index + 1}</span><p className="mt-5 text-lg font-medium leading-relaxed text-tide-ink">{rule}</p></div>)}</div>
      </div></section>

      <section className="px-5 py-20 sm:px-8 sm:py-28"><div className="mx-auto max-w-5xl">
        <EditorialHeading eyebrow={document.carry.eyebrow} title={document.carry.title} body={document.carry.body} />
        <div className="mt-12 grid gap-8 lg:grid-cols-2"><div className="rounded-3xl border border-tide-line bg-tide-glass p-6 backdrop-blur-xl sm:p-8"><Waves className="h-8 w-8 text-tide-accent" aria-hidden="true" /><p className="mt-5 font-feature-display text-3xl font-bold text-tide-foreground">{document.carry.quote}</p></div><div className="space-y-3"><h2 className="font-feature-display text-3xl font-bold text-tide-foreground">{document.carry.formulaTitle}</h2><ul className="space-y-3">{document.carry.formula.map((line) => <li key={line} className="flex gap-3 text-base leading-relaxed text-tide-muted"><Check className="mt-1 h-5 w-5 shrink-0 text-tide-accent" aria-hidden="true" /><span>{line}</span></li>)}</ul></div></div>
      </div></section>

      <section className="tide-levels-section bg-tide-mid px-5 py-20 sm:px-8 sm:py-28"><div className="mx-auto max-w-5xl">
        <EditorialHeading eyebrow={t("planner:tidePage.levelsEyebrow")} title={t("planner:tidePage.levelsTitle")} body={t("planner:tidePage.levelsLead")} />
        <ol className="mt-12 grid gap-4">{ENERGY_STEP_V2_ORDER.map((level, index) => <li key={level} className="tide-level-card border-t border-tide-line py-6"><span className="tide-level-number font-display text-3xl font-semibold text-tide-accent">{String(index + 1).padStart(2, "0")}</span><p className="tide-level-title text-lg font-bold text-tide-foreground">{t(`planner:energy.modelV2.steps.${level}`)}</p><WaveLevelArt src={ENERGY_WAVE_VISUAL[level].imageUrl} index={index} /><p className="tide-level-copy text-base leading-relaxed text-tide-muted">{t(`planner:energy.modelV2.stepHelp.${level}`)}</p></li>)}</ol>
      </div></section>

      <section className="tide-ledger-section ink-tokens border-y border-border px-5 pb-12 pt-20 sm:px-8 sm:py-28"><div className="mx-auto max-w-5xl">
        <EditorialHeading eyebrow={t("planner:tidePage.ledgerEyebrow")} title={t("planner:tidePage.ledgerTitle")} body={t("planner:tidePage.ledgerBody")} />

        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          <LedgerPrinciple icon={<EnergyAccountPaneDot pane="start" />} title={t("planner:tidePage.ledgerMorningTitle")} body={t("planner:tidePage.ledgerMorningBody")} />
          <LedgerPrinciple icon={<span className="flex gap-1" aria-hidden="true"><EnergyAccountPaneDot pane="minus" /><EnergyAccountPaneDot pane="plus" /></span>} title={t("planner:tidePage.ledgerBatteryTitle")} body={t("planner:tidePage.ledgerBatteryBody")} />
          <LedgerPrinciple icon={<span className="grid h-10 w-10 place-items-center rounded-full bg-muted text-foreground"><Waves className="h-5 w-5" aria-hidden="true" /></span>} title={t("planner:tidePage.ledgerAfterglowTitle")} body={t("planner:tidePage.ledgerAfterglowBody")} />
        </div>

        <div className="glass-ink-raised mt-10 rounded-3xl p-5 sm:p-8">
          <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
            <div>
              <h3 className="font-feature-display text-2xl font-bold text-tide-foreground">{t("planner:tidePage.ledgerSegmentsTitle")}</h3>
              <p className="mt-3 text-base leading-relaxed text-tide-muted">{t("planner:tidePage.ledgerSegmentsBody")}</p>
               <EnergySegmentBar charge={bufferedExample.startCharge} forecast={bufferedExample.endCharge} afterglow={bufferedExample.morningPenalty} label={t("planner:energy.barLabel")} afterglowLabel={t("planner:energy.tide.floodAria", { value: bufferedExample.morningPenalty })} className="mt-6" />
              <div className="mt-4 flex items-center justify-between gap-3 text-base text-tide-muted">
                 <span>{t("planner:tidePage.ledgerStart", { value: bufferedExample.startCharge })}</span>
                 <span>{t("planner:tidePage.ledgerEnd", { value: bufferedExample.endCharge })}</span>
              </div>
            </div>
            <div>
              <h3 className="font-feature-display text-2xl font-bold text-tide-foreground">{t("planner:tidePage.ledgerLanguageTitle")}</h3>
              <p className="mt-3 text-base leading-relaxed text-tide-muted">{t("planner:tidePage.ledgerLanguageBody")}</p>
               <p className="mt-4 text-xs font-bold uppercase tracking-wide text-tide-muted">{t("planner:tidePage.ledgerBasePer30")}</p>
               <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
                 {ENERGY_STEP_V2_ORDER.map((level) => {
                   const delta = ENERGY_STEP_V2_DELTA[level];
                   return <div key={level} className="text-center"><EnergyImpactChip delta={delta} label={t(`planner:energy.modelV2.steps.${level}`)} className="min-h-11 min-w-12 text-base" /><p className="mt-2 text-sm font-semibold tabular-nums text-muted-foreground">{signedPercent(delta)}</p><p className="mt-1 text-sm leading-snug text-muted-foreground">{t(`planner:energy.modelV2.steps.${level}`)}</p></div>;
                 })}
              </div>
              <p className="mt-4 text-base leading-relaxed text-tide-muted">{t("planner:energy.modelV2.regulationCap")}</p>
            </div>
          </div>
        </div>

      </div></section>

      <TwoAxisSection />

      <AppBookingSection />

      <TideBirthdayComparison />

      <TideSequenceChapter chapter={document.sequence} surface={surface} />

      <section className="bg-tide-sky-header px-5 py-20 text-tide-header-ink sm:px-8 sm:py-28"><div className="mx-auto max-w-5xl">
        <EditorialHeading eyebrow={t("planner:tidePage.scienceEyebrow")} title={t("planner:tidePage.scienceTitle")} body={t("planner:tidePage.scienceBody")} light />
        <div className="mt-10 flex flex-wrap gap-3">{curated.map((study) => <StudyPreviewPill key={study.slug} title={study.title} coverUrl={study.coverImageUrl} studySlug={study.slug} meta={[study.journal, study.year].filter(Boolean).join(" · ")} tooltipEyebrow={t("planner:tidePage.studyEyebrow")} ariaLabel={t("planner:tidePage.openStudy", { title: study.title })} onOpen={() => openStudyOverlay(study.slug, surface === "overlay" ? "elevated" : "base", "tide-page")} className="max-w-full" />)}</div>
        <p className="mt-8 max-w-3xl text-base leading-relaxed text-tide-paper-muted">{t("planner:tidePage.scienceBoundary")}</p>
      </div></section>

      <section className="tide-wave-footer overflow-hidden bg-tide-deep text-center">
        <div className="tide-footer-art relative overflow-hidden"><img src={tideArtwork.url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /><div className="tide-footer-art-fade absolute inset-0" aria-hidden="true" /></div>
        <div className="relative mx-auto max-w-3xl px-5 pb-24 pt-10 sm:px-8 sm:pb-24 sm:pt-12"><p className="text-xs font-bold uppercase tracking-wide text-tide-accent">{t("planner:tidePage.sourceEyebrow")}</p><h2 className="mt-4 font-feature-display text-3xl font-bold text-tide-foreground sm:text-5xl">{t("planner:tidePage.sourceTitle")}</h2><p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-tide-foreground">{t("planner:tidePage.source")}</p><p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-tide-muted">{t("planner:tidePage.disclaimer")}</p>{surface === "standalone" ? <Button data-tide-copy-exclude asChild size="lg" className="mt-8 min-h-11 rounded-full bg-tide-cta px-7 text-tide-cta-foreground hover:bg-tide-cta/90"><Link to="/erleben" search={locale === "en" ? { lang: "en" } : {}}>{t("planner:tidePage.demoCta")}<ArrowRight aria-hidden="true" /></Link></Button> : onClose ? <Button data-tide-copy-exclude type="button" size="lg" variant="ghost" onClick={onClose} className="tide-footer-close mt-8 min-h-11 rounded-full px-6 text-tide-foreground hover:text-tide-foreground"><X className="h-5 w-5" aria-hidden="true" />{t("planner:tidePage.close")}</Button> : null}</div>
      </section>
    </article>
  );
}

const TWO_AXIS_EXAMPLES = [
  { key: "birthday", feel: "loves", battery: "empty" },
  { key: "bath", feel: "meltdown", battery: "charged" },
  { key: "homework", feel: "resists", battery: "tired" },
  { key: "trampoline", feel: "loves", battery: "charged" },
] as const;

function TwoAxisSection() {
  const { t, i18n } = useTranslation(["planner"]);
  const locale = i18n.resolvedLanguage === "en" ? "en" : "de";
  return (
    <section className="bg-tide-paper px-5 py-20 text-tide-ink sm:px-8 sm:py-28">
      <div className="mx-auto max-w-5xl">
        <EditorialHeading light eyebrow={t("planner:tidePage.twoAxis.eyebrow")} title={t("planner:tidePage.twoAxis.title")} body={t("planner:tidePage.twoAxis.body")} />
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-tide-paper-line bg-tide-paper-raised p-3 sm:p-6">
            <p className="text-base font-semibold text-tide-ink">1 · {t("planner:energy.twoAxis.startQuestion", { childName: t("planner:tidePage.twoAxis.child") })}</p>
            <ul lang={locale} className="mt-4 grid grid-cols-5 gap-1">{START_FEEL_ORDER.map((f) => <li key={f} className="flex min-w-0 flex-col items-center gap-1 text-center [overflow-wrap:anywhere]"><span className="text-3xl" aria-hidden="true">{START_FEEL_EMOJI[f]}</span><span className="min-w-0 hyphens-auto break-words text-[0.8125rem] font-semibold sm:text-sm leading-tight text-tide-paper-muted">{t(`planner:energy.twoAxis.feel.${f}`)}</span></li>)}</ul>
          </div>
          <div className="rounded-3xl border border-tide-paper-line bg-tide-paper-raised p-3 sm:p-6">
            <p className="text-base font-semibold text-tide-ink">2 · {t("planner:energy.twoAxis.batteryQuestion", { childName: t("planner:tidePage.twoAxis.child") })}</p>
            <ul lang={locale} className="mt-4 grid grid-cols-5 gap-1">{AFTER_BATTERY_ORDER.map((b) => <li key={b} className="flex min-w-0 flex-col items-center gap-1 text-center [overflow-wrap:anywhere]"><span className="text-3xl" aria-hidden="true">{AFTER_BATTERY_EMOJI[b]}</span><span className="min-w-0 hyphens-auto break-words text-[0.8125rem] font-semibold sm:text-sm leading-tight text-tide-paper-muted"><span className="block text-base font-bold text-tide-ink">{ENERGY_STEP_V2_GLYPH[stepFromBattery(b)]}</span>{t(`planner:energy.twoAxis.battery.${b}`)}</span></li>)}</ul>
          </div>
        </div>
        <p className="mt-6 max-w-3xl text-lg leading-relaxed text-tide-ink">{t("planner:tidePage.twoAxis.rule")}</p>
        <div className="mt-10 max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-wide text-tide-paper-accent">{t("planner:tidePage.twoAxis.exampleHeading")}</p>
          <p className="mt-2 text-base leading-relaxed text-tide-paper-muted">{t("planner:tidePage.twoAxis.exampleNote")}</p>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {TWO_AXIS_EXAMPLES.map((ex) => {
            const r = resolveTwoAxis({ feel: ex.feel, battery: ex.battery });
            return (
              <div key={ex.key} className="rounded-2xl border border-tide-paper-line bg-tide-paper-raised p-5">
                <p className="text-lg font-bold text-tide-ink">{t(`planner:tidePage.twoAxis.examples.${ex.key}`)}</p>
                <p className="mt-2 text-2xl" aria-hidden="true">{START_FEEL_EMOJI[ex.feel]} → {AFTER_BATTERY_EMOJI[ex.battery]}</p>
                <p className="mt-2 text-base font-semibold text-tide-ink">{ENERGY_STEP_V2_GLYPH[r.step]} {signedEnergyLabel(ENERGY_STEP_V2_DELTA[r.step])} · {t(`planner:energy.modelV2.afterglow.${r.afterglow}.label`)}</p>
                <p className="mt-1 text-base text-tide-paper-muted">{t(`planner:energy.twoAxis.insight.${r.insight}`)}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function AppBookingSection() {
  const { t } = useTranslation(["planner"]);
  return (
    <section className="bg-tide-paper px-5 py-20 text-tide-ink sm:px-8 sm:py-28">
      <div className="mx-auto max-w-5xl">
        <EditorialHeading light eyebrow={t("planner:tidePage.bookingGuide.eyebrow")} title={t("planner:tidePage.bookingGuide.title")} body={t("planner:tidePage.bookingGuide.body")} />
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl border border-tide-paper-line bg-tide-paper-raised p-5 sm:p-6">
            <p className="text-xs font-bold uppercase tracking-wide text-tide-paper-accent">{t("planner:tidePage.transition.eyebrow")}</p>
            <h3 className="mt-2 text-2xl font-bold text-tide-ink"><span aria-hidden="true">🚪 </span>{t("planner:tidePage.transition.title")}</h3>
            <p className="mt-3 text-base leading-relaxed text-tide-paper-muted">{t("planner:tidePage.transition.body")}</p>
            <ul className="mt-4 space-y-2 text-lg font-semibold text-tide-ink">
              <li>{START_FEEL_EMOJI.resists} {t("planner:energy.twoAxis.feel.resists")} · {TRANSITION_COST.resists} %</li>
              <li>{START_FEEL_EMOJI.meltdown} {t("planner:energy.twoAxis.feel.meltdown")} · {TRANSITION_COST.meltdown} %</li>
            </ul>
          </div>
          <div className="rounded-3xl border border-tide-paper-line bg-tide-paper-raised p-5 sm:p-6">
            <p className="text-xs font-bold uppercase tracking-wide text-tide-paper-accent">{t("planner:tidePage.morningCarry.eyebrow")}</p>
            <h3 className="mt-2 text-2xl font-bold text-tide-ink"><span aria-hidden="true">🌊 </span>{t("planner:tidePage.morningCarry.title")}</h3>
            <p className="mt-3 text-base leading-relaxed text-tide-paper-muted">{t("planner:tidePage.morningCarry.body")}</p>
            <ul className="mt-4 space-y-1 text-base tabular-nums text-tide-ink">
              <li>{t("planner:tidePage.morningCarry.line1")}</li>
              <li className="font-semibold">{t("planner:tidePage.morningCarry.line2")}</li>
              <li>{t("planner:tidePage.morningCarry.line3")}</li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

function EditorialHeading({ eyebrow, title, body, light = false }: { eyebrow: string; title: string; body: string; light?: boolean }) {
  return <header className="max-w-3xl"><p className={cn("text-xs font-bold uppercase tracking-wide", light ? "text-tide-paper-accent" : "text-tide-accent")}>{eyebrow}</p><h2 className={cn("mt-4 text-balance font-feature-display text-3xl font-bold leading-tight sm:text-5xl", light ? "text-tide-ink" : "text-tide-foreground")}>{title}</h2><p className={cn("mt-5 text-lg leading-relaxed", light ? "text-tide-paper-muted" : "text-tide-muted")}>{body}</p></header>;
}

function LedgerPrinciple({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return <div className="glass-ink-raised rounded-3xl p-5"><div className="flex min-h-11 items-center">{icon}</div><h3 className="mt-5 font-feature-display text-2xl font-bold text-foreground">{title}</h3><p className="mt-3 text-base leading-relaxed text-muted-foreground">{body}</p></div>;
}

function WaveLevelArt({ src, index }: { src: string; index: number }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !loaded) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      setVisible(true);
      observer.disconnect();
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.2 });
    observer.observe(root);
    return () => observer.disconnect();
  }, [loaded]);

  return <div ref={rootRef} className={cn("tide-level-art h-24 overflow-hidden rounded-[50%] sm:h-20", visible && "is-visible")} data-wave-index={index}><img src={src} alt="" loading="lazy" onLoad={() => setLoaded(true)} className="h-full w-full object-cover" /></div>;
}

function signedPercent(value: number) {
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)} %`;
}
