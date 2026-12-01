/**
 * KidMicroStepOverlay — "Zeig mir wie": one activity, broken into a handful of
 * tiny pictures.
 *
 * First principles for the child's side:
 *   - ONE step fills the screen. No list, no scrolling, no counting pressure.
 *   - The picture is the message; the words are a caption, not the content.
 *   - Forward is one huge tap. Back exists, quietly, for the child who wants it.
 *   - Closing is always possible: the steps are an offer, never a cage.
 *   - The bear names each step out loud when the voice is on.
 *
 * It opens as the same bottom drawer the child already knows from the veto
 * screen (`KidChoiceDrawer`): everything underneath is dimmed away, and a swipe
 * down closes it. The overlay owns no data: the steps come from the family's
 * activity list (a step is an activity with a parent), so pictures, voice and
 * wording are the ones the parents already curated.
 *
 * Layout rule (all screen sizes): the drawer NEVER scrolls. Chrome, caption,
 * bar and the forward button are always fully visible; the picture is the only
 * flexible part and shrinks into whatever height is left, staying square.
 */
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, Pause, Play, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { KidConceptImage } from "@/components/kid/KidConceptImage";
import { LocalizedLabel } from "@/components/i18n/LocalizedLabel";
import { Drawer, DrawerContent, DrawerTitle } from "./KidSheet";
import {
  advanceStep,
  handsOffAdvance,
  resolveStepSeconds,
  stepProgressLabel,
} from "@elija-os/core/symbols/microSteps";
import { cn } from "@/lib/utils";

export type KidMicroStepView = {
  id: string;
  conceptKey: string;
  label: string;
  /** The step's own timer; `null` means the activity's general one applies. */
  seconds?: number | null;
};

export function KidMicroStepOverlay({
  open,
  steps,
  imageUrlByConcept,
  onClose,
  onFinished,
  onSpeakStep,
  stepSeconds,
  handsOff = false,
}: {
  open: boolean;
  steps: KidMicroStepView[];
  imageUrlByConcept: Map<string, string>;
  /** The activity's general timer. A step may carry its own instead. */
  stepSeconds?: number | null;
  /** Hands-off: a full bar turns the page by itself. Needs a timer to do so. */
  handsOff?: boolean;
  onClose: () => void;
  /** The last step was confirmed — the caller decides what "done" means. */
  onFinished: () => void;
  onSpeakStep?: (label: string) => void;
}) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);

  // Every opening starts at step one: the child asked for help NOW.
  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  const step = steps[index];

  /* The step's own timer wins over the activity's general one. */
  const timer = resolveStepSeconds({
    parentSeconds: stepSeconds,
    stepSeconds: step?.seconds,
  });
  const seconds = timer.seconds;

  /* Auto-advance is a switch the child holds, not a setting hidden in the
     parent app: hands-off decides how it STARTS, the round button below the
     picture pauses and resumes it at any moment. */
  const [autoRunning, setAutoRunning] = useState(handsOff);
  useEffect(() => {
    if (open) setAutoRunning(handsOff);
  }, [open, handsOff]);

  /* A calm bar, not a countdown. While paused nothing happens when it is
     full — the child still decides when to tap "Weiter". */
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    setElapsed(0);
    if (!open || !seconds || seconds <= 0 || !autoRunning) return;
    const ticker = window.setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => window.clearInterval(ticker);
  }, [open, step?.id, seconds, autoRunning]);

  // The bear names the step the child is looking at.
  useEffect(() => {
    if (!open || !step?.label) return;
    onSpeakStep?.(step.label);
    // Deliberately keyed on the step only: re-speaking on every render would
    // talk over the child.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step?.id]);

  const progress = stepProgressLabel(index, steps.length);

  function next() {
    const result = advanceStep({ index, total: steps.length });
    if (result.done) {
      onFinished();
      return;
    }
    setIndex(result.nextIndex);
  }

  /* Hands-off: the page turns itself once this step's bar is full. The child
     can always tap earlier, go back, or close — nothing is locked. */
  useEffect(() => {
    if (!open) return;
    if (!handsOffAdvance({ handsOff: autoRunning, seconds, elapsed })) return;
    next();
    // `next` is stable enough for this effect; re-running on every render would
    // fast-forward the whole chain.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, autoRunning, seconds, elapsed]);

  return (
    <Drawer
      open={open && steps.length > 0}
      shouldScaleBackground={false}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      {/* The embedded Kid View sits at z-[100] inside /admin/live, so a default
          z-50 drawer would open BEHIND the child's screen. */}
      <DrawerContent
        overlayClassName="z-[130]"
        className="z-[131] h-[92dvh] max-h-[92dvh] border-elija-line bg-elija-void text-elija-foreground"
      >
        <DrawerTitle className="sr-only">
          {t("live:microSteps.title", { defaultValue: "Schritt für Schritt" })}
        </DrawerTitle>

        {step ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Quiet chrome: close on the left, the step counter as dots. */}
            <div className="flex shrink-0 items-center justify-between gap-3 px-5 pt-1">
              <button
                type="button"
                onClick={onClose}
                aria-label={t("live:microSteps.close", { defaultValue: "Schließen" })}
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-elija-line bg-elija-panel text-elija-foreground/80 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70"
              >
                <X className="h-9 w-9" strokeWidth={2.75} />
              </button>
              <div className="flex items-center gap-2" aria-hidden>
                {steps.map((s, i) => (
                  <span
                    key={s.id}
                    className={cn(
                      "h-2.5 rounded-full transition-all",
                      i === index ? "w-6 bg-elija-foreground/70" : "w-2.5 bg-elija-foreground/25",
                    )}
                  />
                ))}
              </div>
              <span className="min-w-14 text-right text-lg font-semibold text-elija-foreground/70">
                {progress.current}/{progress.total}
              </span>
            </div>

            {/* The step itself — picture first, words underneath. The picture
                takes every pixel that is left over and not one more, so the
                caption and the button never fall off the screen. */}
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden px-5 pt-3">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={step.id}
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.18 }}
                  className="mx-auto flex h-full min-h-0 w-full max-w-lg flex-col items-center justify-center gap-4"
                >
                  <div className="aspect-square min-h-0 max-w-full flex-1 overflow-hidden rounded-[2rem] border border-elija-line/60 bg-elija-panel">
                    <KidConceptImage
                      className="h-full w-full"
                      src={imageUrlByConcept.get(step.conceptKey)}
                      alt={step.label}
                      fallback={<span className="text-6xl text-elija-foreground/40">◌</span>}
                    />
                  </div>
                  <p className="shrink-0 text-balance text-center text-2xl font-bold leading-snug text-elija-foreground sm:text-3xl">
                    <LocalizedLabel id={null} text={step.label} />
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {seconds && seconds > 0 ? (
              <div className="mx-auto mb-3 mt-3 flex w-full max-w-lg shrink-0 items-center gap-3 px-5">
                {/* Same round glass button the child knows from veto and
                    footprints: one tap turns page-turning on or off. */}
                <button
                  type="button"
                  onClick={() => setAutoRunning((on) => !on)}
                  aria-pressed={autoRunning}
                  aria-label={
                    autoRunning
                      ? t("live:microSteps.autoPause", { defaultValue: "Automatik anhalten" })
                      : t("live:microSteps.autoPlay", { defaultValue: "Automatisch weiter" })
                  }
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-elija-line bg-elija-panel text-elija-foreground/80 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70"
                >
                  {autoRunning ? (
                    <Pause className="h-5 w-5" strokeWidth={2.5} />
                  ) : (
                    <Play className="h-5 w-5" strokeWidth={2.5} />
                  )}
                </button>
                <div
                  className={cn(
                    "min-w-0 flex-1 overflow-hidden rounded-full bg-elija-panel",
                    // Running: the bar actually leads somewhere, so it is
                    // allowed to be a little more present. Still no numbers.
                    autoRunning ? "h-3" : "h-2",
                  )}
                  aria-hidden
                >
                  <div
                    className="h-full rounded-full bg-elija-safe transition-[width] duration-1000 ease-linear"
                    style={{ width: `${Math.min(100, (elapsed / seconds) * 100)}%` }}
                  />
                </div>
              </div>
            ) : null}

            {/* Forward is the whole width on a phone; on tablet/desktop it stays
                inside the picture's column so it never outshouts the image. */}
            <div className="mx-auto flex w-full max-w-lg shrink-0 items-center gap-3 px-5 pb-8">
              <button
                type="button"
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                disabled={index === 0}
                aria-label={t("live:microSteps.back", { defaultValue: "Zurück" })}
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border border-elija-line/70 bg-elija-panel/70 text-elija-foreground/70 disabled:opacity-30 md:h-14 md:w-14"
              >
                <ArrowLeft className="h-6 w-6" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={next}
                className="flex h-16 min-w-0 flex-1 items-center justify-center gap-3 rounded-3xl bg-elija-safe px-6 text-2xl font-bold text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70 md:h-14 md:text-xl"
              >
                <Check className="h-7 w-7 md:h-6 md:w-6" strokeWidth={2.5} />
                {index === steps.length - 1
                  ? t("live:microSteps.finish", { defaultValue: "Fertig" })
                  : t("live:microSteps.next", { defaultValue: "Weiter" })}
              </button>
            </div>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
