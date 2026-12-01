/** `/sanduhr` — free online hourglass: parent setup → distraction-free child view. Same Hourglass + sand math as the app. */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Hand, Lock, Play, Search, SlidersHorizontal, X } from "lucide-react";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { useTranslation } from "react-i18next";

import { filterCatalog, topActivities, type CatalogTheme } from "@elija-os/core/catalog/activityCatalog";
import { TIMER_PRESETS, clampMinutes, runDone, runFraction, runRemainingMs, spokenRemaining, startRun, type OnlineTimerRun } from "@elija-os/core/timer/onlineTimer";
import { Hourglass } from "@/components/kid/Hourglass";
import { playTimerUnlockChime, previewElijaDeviceVoice, primeElijaAudio } from "@/lib/audio/elijaAudio";
import type { PublicCatalogActivity } from "@/lib/catalog/activityCatalog.functions";
const catalogImage = (_id?: string) => "";
const MarketingFooter = (_props: Record<string, unknown>) => null;
const MarketingHeader = (_props: Record<string, unknown>) => null;

import "@/styles/marketing.css";

type Mode = "pure" | "promise";

export function OnlineTimerPage({ list, locale }: { list: PublicCatalogActivity[]; locale: "de" | "en" }) {
  const { t } = useTranslation("landing", { lng: locale });
  const en = locale === "en";
  const [mode, setMode] = useState<Mode>("pure");
  const [minutes, setMinutes] = useState(5);
  const [theme, setTheme] = useState<CatalogTheme>("Klar");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<PublicCatalogActivity | null>(null);
  const [talker, setTalker] = useState(true);
  const [run, setRun] = useState<OnlineTimerRun | null>(null);

  const label = (a: PublicCatalogActivity) => (en ? a.labelEn : a.labelDe);
  const choices = useMemo(() => (q.trim() ? filterCatalog(list, q, "all") : topActivities(list, 12)).filter((a) => a.art[theme] || a.art.Klar).slice(0, 12), [list, q, theme]);
  const activityName = mode === "promise" && picked ? label(picked) : null;
  const activityImg = mode === "promise" && picked ? catalogImage(picked.art, picked.art[theme] ? theme : "Klar", 640) : null;

  const start = () => { void primeElijaAudio(); setRun(startRun(minutes, Date.now())); };

  const [open, setOpen] = useState(false);
  const [demo, setDemo] = useState(1);
  useEffect(() => { const id = window.setInterval(() => setDemo((f) => (f <= 0.02 ? 1 : f - 1 / 90)), 1000); return () => window.clearInterval(id); }, []);
  const launch = () => { setOpen(false); start(); };
  const row = "flex min-h-12 items-center justify-between gap-4 px-4 py-3";

  return (
    <div data-rich-tone="dark" className="landing-root min-h-dvh bg-features-article text-features-article-foreground">
      <MarketingHeader />
      <main className="mk-surface-deep">
        <section className="mx-auto max-w-3xl px-5 pb-16 pt-6 sm:px-6 md:pt-12">
          <p className="text-xs font-semibold uppercase tracking-widest text-features-stage-accent">{t("timer.kicker")}</p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tight text-features-article-foreground sm:text-4xl">{t("timer.title")}</h1>
          <p className="mt-3 text-base leading-relaxed text-features-article-muted">{t("timer.sub")}</p>

          <div className="mt-6 rounded-3xl bg-app-chrome p-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-8">
              {activityName ? (
                <div className="flex flex-col items-center gap-2 rounded-3xl bg-features-article-foreground/10 p-3">
                  {activityImg ? <img src={activityImg} alt="" className="h-24 w-24 rounded-2xl bg-features-article-foreground object-cover sm:h-36 sm:w-36" /> : null}
                  <span className="text-lg font-semibold text-features-article-foreground">{activityName}</span>
                </div>
              ) : null}
              <button type="button" onClick={() => setOpen(true)} aria-label={t("timer.settingsTitle")} className="rounded-full p-2">
                <Hourglass fraction={demo} running size={activityName ? 200 : 240} className="h-auto max-h-[38dvh] w-auto" />
              </button>
            </div>
            <p className="mt-3 text-center text-sm text-features-article-muted">{t("timer.previewHint")} {t("timer.minLong", { count: minutes })}</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full border border-features-article-foreground/20 text-lg font-semibold text-features-article-foreground">
                <SlidersHorizontal className="h-5 w-5" aria-hidden />{t("timer.setup")}
              </button>
              <button type="button" onClick={mode === "promise" && !picked ? () => setOpen(true) : start} className="marketing-cta inline-flex min-h-14 items-center justify-center gap-2 rounded-full text-lg font-semibold">
                <Play className="h-5 w-5" aria-hidden />{t("timer.startShort")}
              </button>
            </div>
          </div>

          <Bridges locale={locale} />

          <article className="mt-12 space-y-4">
            <h2 className="text-2xl font-semibold text-features-article-foreground">{t("timer.why.title")}</h2>
            <p className="text-base leading-relaxed text-features-article-muted">{t("timer.why.p1")}</p>
            <p className="text-base leading-relaxed text-features-article-muted">{t("timer.why.p2")}</p>
          </article>
        </section>
      </main>
      <MarketingFooter />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent surface="ink" className="max-h-[92dvh]">
          <div className="overflow-y-auto px-5 pb-8 pt-4">
            <DrawerTitle className="text-xl text-features-article-foreground">{t("timer.settingsTitle")}</DrawerTitle>
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-features-article-foreground/10 p-1" role="group" aria-label={t("timer.mode.label")}>
              {(["pure", "promise"] as const).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
                  className={`min-h-11 rounded-full px-3 text-base font-semibold ${mode === m ? "bg-features-stage-accent text-features-article" : "text-features-article-foreground"}`}>{t(`timer.mode.${m}`)}</button>
              ))}
            </div>

            <p className="mt-6 px-1 text-xs font-semibold uppercase tracking-widest text-features-article-muted">{t("timer.time")}</p>
            <div className="mt-2 overflow-hidden rounded-2xl bg-features-article-foreground/10">
              <div className="grid grid-cols-6 gap-1 p-2">
                {TIMER_PRESETS.map((p) => (
                  <button key={p} type="button" aria-pressed={minutes === p} onClick={() => setMinutes(p)}
                    className={`min-h-11 rounded-xl text-base font-semibold ${minutes === p ? "bg-features-stage-accent text-features-article" : "text-features-article-foreground"}`}>{p}</button>
                ))}
              </div>
              <div className={`${row} border-t border-features-article-foreground/10`}>
                <button type="button" aria-label={t("timer.less")} onClick={() => setMinutes((m) => clampMinutes(m - 1))} className="h-11 w-11 rounded-full bg-features-article-foreground/10 text-xl font-semibold text-features-article-foreground">−</button>
                <span className="text-lg font-semibold text-features-article-foreground" aria-live="polite">{t("timer.minLong", { count: minutes })}</span>
                <button type="button" aria-label={t("timer.more")} onClick={() => setMinutes((m) => clampMinutes(m + 1))} className="h-11 w-11 rounded-full bg-features-article-foreground/10 text-xl font-semibold text-features-article-foreground">+</button>
              </div>
            </div>

            {mode === "promise" ? (
              <>
                <p className="mt-6 px-1 text-xs font-semibold uppercase tracking-widest text-features-article-muted">{t("timer.after")}</p>
                <div className="mt-2 rounded-2xl bg-features-article-foreground/10 p-3">
                  <div className="flex gap-2" role="group">
                    {(["Klar"] as const).map((th) => (
                      <button key={th} type="button" aria-pressed={theme === th} onClick={() => setTheme(th)}
                        className={`min-h-11 rounded-full px-4 text-base font-semibold ${theme === th ? "bg-features-stage-accent text-features-article" : "text-features-article-foreground"}`}>{t(`catalog.theme.${th}`)}</button>
                    ))}
                  </div>
                  <label className="mt-3 flex min-h-11 items-center gap-3 rounded-full bg-features-article-foreground/10 px-4">
                    <Search className="h-5 w-5 text-features-article-muted" aria-hidden />
                    <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("timer.search")} aria-label={t("timer.search")}
                      className="h-11 w-full bg-transparent text-base text-features-article-foreground placeholder:text-features-article-muted focus:outline-none" />
                  </label>
                  <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {choices.map((a) => {
                      const img = catalogImage(a.art, a.art[theme] ? theme : "Klar", 160);
                      const on = picked?.key === a.key;
                      return (
                        <button key={a.key} type="button" aria-pressed={on} onClick={() => setPicked(a)}
                          className={`flex flex-col items-center gap-1 rounded-2xl p-2 ${on ? "bg-features-stage-accent/25 ring-2 ring-features-stage-accent" : "bg-features-article-foreground/5"}`}>
                          {img ? <img src={img} alt="" loading="lazy" className="aspect-square w-full rounded-xl bg-features-article-foreground object-cover" /> : null}
                          <span className="line-clamp-2 text-sm font-semibold text-features-article-foreground">{label(a)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : null}

            <p className="mt-6 px-1 text-xs font-semibold uppercase tracking-widest text-features-article-muted">{t("timer.options")}</p>
            <label className={`${row} mt-2 cursor-pointer rounded-2xl bg-features-article-foreground/10`}>
              <span className="text-base font-semibold text-features-article-foreground">{t("timer.talker")}<span className="block text-sm font-normal text-features-article-muted">{t("timer.talkerHint")}</span></span>
              <input type="checkbox" checked={talker} onChange={(e) => setTalker(e.target.checked)} className="h-6 w-6 shrink-0 accent-features-stage-accent" />
            </label>

            <button type="button" onClick={launch} disabled={mode === "promise" && !picked}
              className="marketing-cta mt-6 inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-full px-8 text-lg font-semibold disabled:opacity-50">
              {t("timer.start")}<ArrowRight className="h-5 w-5" aria-hidden />
            </button>
            {mode === "promise" && !picked ? <p className="mt-2 text-center text-sm text-features-article-muted">{t("timer.pickFirst")}</p> : null}
          </div>
        </DrawerContent>
      </Drawer>

      {run ? <ChildView run={run} locale={locale} talker={talker} activityName={activityName} activityImg={activityImg} onExit={() => setRun(null)} /> : null}
    </div>
  );
}

function Bridges({ locale }: { locale: "de" | "en" }) {
  const { t } = useTranslation("landing", { lng: locale });
  return (
    <div className="mt-8 grid gap-3 sm:grid-cols-2">
      <Link to="/top-100-bildkarten" className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-features-article-foreground/15 bg-features-article-foreground/5 px-5 py-4 text-base font-semibold text-features-article-foreground">
        {t("timer.bridge.cards")}<ArrowRight className="h-5 w-5 shrink-0 text-features-stage-accent" aria-hidden />
      </Link>
      <Link to="/erleben" className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-features-article-foreground/15 bg-features-article-foreground/5 px-5 py-4 text-base font-semibold text-features-article-foreground">
        {t("timer.bridge.demo")}<ArrowRight className="h-5 w-5 shrink-0 text-features-stage-accent" aria-hidden />
      </Link>
    </div>
  );
}

function ChildView({ run, locale, talker, activityName, activityImg, onExit }: { run: OnlineTimerRun; locale: "de" | "en"; talker: boolean; activityName: string | null; activityImg: string | null; onExit: () => void }) {
  const { t } = useTranslation("landing", { lng: locale });
  const [now, setNow] = useState(() => Date.now());
  const [holding, setHolding] = useState(false);
  const glass = useRef<HTMLButtonElement>(null);
  const speaking = useRef(false);
  const endedOnce = useRef(false);
  const hold = useRef<number | null>(null);
  const done = runDone(run, now);

  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  useEffect(() => { const prev = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = prev; }; }, []);

  const say = (text: string) => {
    if (speaking.current) return; // a repeat tap waits for the sentence instead of cutting it off
    speaking.current = true;
    void previewElijaDeviceVoice(text, locale).finally(() => { speaking.current = false; });
  };

  useEffect(() => {
    if (!done || endedOnce.current) return;
    endedOnce.current = true;
    playTimerUnlockChime();
    if (talker) window.setTimeout(() => say(activityName ? t("timer.say.doneWith", { activity: activityName }) : t("timer.say.done")), 900);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = () => {
    // Pulse without remounting, so the running sand transition is never reset.
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) glass.current?.animate([{ transform: "scale(1)" }, { transform: "scale(0.96)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" });
    if (!talker) return;
    if (done) { say(activityName ? t("timer.say.doneWith", { activity: activityName }) : t("timer.say.done")); return; }
    const r = spokenRemaining(runRemainingMs(run, Date.now()));
    const rest = r.unit === "lessThanMinute" ? t("timer.say.lessThanMinute") : t("timer.say.minutes", { count: r.count });
    say(activityName ? t("timer.say.runningWith", { activity: activityName, rest }) : t("timer.say.running", { rest }));
  };

  const startHold = () => { setHolding(true); hold.current = window.setTimeout(onExit, 2000); };
  const stopHold = () => { setHolding(false); if (hold.current) window.clearTimeout(hold.current); hold.current = null; };
  useEffect(() => () => { if (hold.current) window.clearTimeout(hold.current); }, []);

  return (
    <div role="dialog" aria-modal="true" aria-label={t("timer.childLabel")} className="fixed inset-0 z-[100] overflow-y-auto bg-app-chrome text-features-article-foreground">
      <button type="button" aria-label={t("timer.exitHold")} onPointerDown={startHold} onPointerUp={stopHold} onPointerLeave={stopHold} onPointerCancel={stopHold} onContextMenu={(e) => e.preventDefault()}
        className="fixed bottom-0 left-1/2 z-10 flex min-h-12 -translate-x-1/2 touch-none select-none items-center gap-2 overflow-hidden rounded-t-2xl bg-features-article-foreground/10 px-5 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 text-features-article-muted">
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 bg-features-stage-accent/30" style={{ width: holding ? "100%" : "0%", transition: holding ? "width 2s linear" : "width 0.15s ease-out" }} />
        <Lock className="relative h-5 w-5" aria-hidden />
        <span className="relative text-sm font-semibold">{t("timer.holdHint")}</span>
        <Hand className="relative h-5 w-5" aria-hidden />
      </button>
      <div className="flex min-h-full flex-col flex-wrap items-center justify-center gap-4 px-6 py-16 sm:gap-6 [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:py-4">
      {activityName ? (
        <div className={`flex flex-col items-center gap-2 rounded-3xl p-4 ${done ? "bg-features-stage-accent/25 ring-4 ring-features-stage-accent" : "bg-features-article-foreground/10"}`}>
          {activityImg ? <img src={activityImg} alt="" className="h-28 w-28 rounded-2xl bg-features-article-foreground object-cover sm:h-48 sm:w-48" /> : null}
          <span className="text-2xl font-semibold text-features-article-foreground">{activityName}</span>
        </div>
      ) : null}
      <button ref={glass} type="button" onClick={tap} aria-label={t("timer.tapMe")} className="rounded-full p-2 sm:p-4">
        <Hourglass fraction={runFraction(run, now)} running={!done} size={activityName ? 220 : 300} className="h-auto max-h-[45dvh] w-auto sm:max-h-[55dvh]" />
      </button>
      <p className="rounded-full bg-features-article-foreground/10 px-6 py-3 text-xl font-semibold text-features-article-foreground">{done ? t("timer.doneBubble") : talker ? t("timer.tapMe") : t("timer.running")}</p>
      {done ? (
        <button type="button" onClick={onExit} className="marketing-cta inline-flex min-h-14 items-center gap-2 rounded-full px-8 text-lg font-semibold">
          <X className="h-5 w-5" aria-hidden />{t("timer.newTimer")}
        </button>
      ) : null}
      </div>
    </div>
  );
}
