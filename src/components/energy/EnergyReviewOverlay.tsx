import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { AfterglowTendency } from "@elija-os/core/energy/energyModelV2";
import { batteryFromStep, type AfterBattery, type StartFeel } from "@elija-os/core/energy/twoAxisModel";
import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";
import { useRegisterPublicOverlay } from "@/lib/overlays/publicOverlayStack";
import { cn } from "@/lib/utils";
import type { TideState } from "@/types/tideState";
import { EditorCard } from "@/components/admin/symbols/editor/EditorCard";
import { ActivityEnergyHeader } from "./ActivityEnergyHeader";
import { TwoAxisEnergyEditor, twoAxisReasonText } from "./TwoAxisEnergyEditor";

type ReviewConcept = TideState["reviewConcepts"][number];
type Draft = { feel: StartFeel; battery: AfterBattery; afterglowOverride: AfterglowTendency | null };

function initialDraft(concept: ReviewConcept): Draft {
  return {
    feel: concept.startFeel ?? "nudge",
    battery: concept.afterBattery ?? batteryFromStep(concept.step ?? null),
    afterglowOverride: concept.afterglowOverride ?? null,
  };
}

export function EnergyReviewOverlay({
  open,
  concepts,
  drafts,
  setDrafts,
  isFounder,
  readOnly,
  onClose,
  onConfirm,
}: {
  open: boolean;
  concepts: TideState["reviewConcepts"];
  drafts: Record<string, Draft>;
  setDrafts: Dispatch<SetStateAction<Record<string, Draft>>>;
  isFounder: boolean;
  readOnly?: boolean;
  onClose: () => void;
  onConfirm: (id: string, draft: Draft, allFamilies: boolean) => Promise<void>;
}) {
  const { t } = useTranslation(["planner", "symbols"]);
  const [index, setIndex] = useState(0);
  const [columns, setColumns] = useState(1);
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  useRegisterPublicOverlay("gallery", open);
  const activeIndex = Math.min(index, Math.max(0, concepts.length - 1));
  const concept = concepts[activeIndex];
  const current = concept ? (drafts[concept.id] ?? initialDraft(concept)) : null;
  const pageStart = Math.floor(activeIndex / columns) * columns;
  const visibleConcepts = concepts.slice(pageStart, pageStart + columns);
  const progress = columns === 2 && visibleConcepts.length === 2
    ? t("planner:energy.twoAxis.reviewProgressRange", {
        first: pageStart + 1,
        last: pageStart + visibleConcepts.length,
        total: concepts.length,
      })
    : t("planner:energy.twoAxis.reviewProgress", {
        current: pageStart + 1,
        total: concepts.length,
      });

  useEffect(() => {
    if (!open) return;
    setIndex((value) => Math.max(0, Math.min(concepts.length - 1, value)));
  }, [concepts.length, open]);

  useEffect(() => {
    if (!open) return;
    const query = window.matchMedia("(min-width: 1024px)");
    const sync = () => setColumns(query.matches ? 2 : 1);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") setIndex((value) => Math.max(0, value - columns));
      if (event.key === "ArrowRight") setIndex((value) => Math.min(concepts.length - 1, value + columns));
      if (event.key !== "Tab") return;
      const focusable = Array.from(rootRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? []);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [columns, concepts.length, onClose, open]);

  if (!open || !concept || !current || typeof document === "undefined") return null;
  const go = (next: number) => setIndex(Math.max(0, Math.min(concepts.length - 1, next)));
  const save = async (item: ReviewConcept, draft: Draft, allFamilies: boolean) => {
    await onConfirm(item.id, draft, allFamilies);
    setDrafts((all) => {
      const next = { ...all };
      delete next[item.id];
      return next;
    });
    setIndex((value) => Math.min(Math.max(0, concepts.length - 2), value));
  };

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={t("planner:energy.tide.reviewTitle", { count: concepts.length })}
      className="energy-review-overlay pointer-events-auto fixed inset-0 z-[999] flex h-dvh max-h-dvh min-h-0 flex-col overflow-hidden bg-app-chrome text-foreground"
    >
      <header className="flex min-h-14 items-center gap-3 border-b border-tide-header-line bg-tide-sky-header px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-tide-header-ink shadow-sm sm:px-6">
        <img src={STATIC_BRAND_LOGO_URL} alt="Elija OS" className="h-8 w-8 shrink-0 rounded-full object-cover" />
        <div className="min-w-0 flex-1 leading-tight">
          <h2 className="truncate text-base font-bold text-tide-header-ink sm:text-lg">{t("planner:energy.tide.reviewTitleBare")}</h2>
          <p className="text-sm font-medium text-tide-header-ink/75">{progress}</p>
        </div>
        <Button ref={closeRef} type="button" variant="ghost" size="icon" onClick={onClose} aria-label={t("planner:energy.twoAxis.reviewClose")} className="tide-glass-close h-11 w-11 rounded-full text-tide-header-ink hover:text-tide-header-ink">
          <X className="h-6 w-6" aria-hidden="true" />
        </Button>
      </header>

      <main
        className="min-h-0 flex-1 touch-pan-y overflow-x-hidden overflow-y-scroll overscroll-y-contain bg-app-chrome [scrollbar-gutter:stable]"
        onTouchStart={(event) => {
          const point = event.touches[0];
          touchStart.current = point ? { x: point.clientX, y: point.clientY } : null;
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          const point = event.changedTouches[0];
          touchStart.current = null;
          if (!start || !point) return;
          const dx = point.clientX - start.x;
          const dy = point.clientY - start.y;
          if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
          go(pageStart + (dx < 0 ? columns : -columns));
        }}
      >
        <div className={cn("mx-auto grid min-h-max w-full max-w-6xl gap-4 px-3 py-4 sm:px-6 sm:py-6", columns === 2 ? "grid-cols-2 items-start" : "grid-cols-1")}>
          {visibleConcepts.map((item) => {
            const draft = drafts[item.id] ?? initialDraft(item);
            return (
              <section
                key={item.id}
                className="min-w-0 animate-in fade-in slide-in-from-right-6 duration-300 motion-reduce:animate-none"
              >
                <div className="mx-auto w-full max-w-2xl space-y-3">
                  <ActivityEnergyHeader conceptId={item.id} label={item.label} />
                  <EditorCard bare icon={null} title={null} colorBoard>
                    <TwoAxisEnergyEditor
                      feel={draft.feel}
                      battery={draft.battery}
                      afterglowOverride={draft.afterglowOverride}
                      reason={twoAxisReasonText(t, item.reason)}
                      onChange={(next) => setDrafts((all) => ({ ...all, [item.id]: next }))}
                    />
                  </EditorCard>
                  <div className="grid gap-2 rounded-3xl bg-white/10 p-3 ring-1 ring-white/15 sm:grid-cols-2">
                    <AsyncButton disabled={readOnly} className="min-h-12 w-full rounded-xl" onClick={() => save(item, draft, false)} errorToast={t("planner:energy.tide.saveFailed")}>
                      {t("planner:energy.twoAxis.confirm")}
                    </AsyncButton>
                    {isFounder ? (
                      <AsyncButton disabled={readOnly} variant="outline" className="min-h-12 w-full rounded-xl border-white/20 bg-white/10 text-slate-50 hover:bg-white/15 hover:text-slate-50" onClick={() => save(item, draft, true)} errorToast={t("planner:energy.tide.saveFailed")}>
                        {t("symbols:scope.propagate.all")}
                      </AsyncButton>
                    ) : null}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      </main>

      <footer className="border-t border-tide-header-line bg-tide-sky-header px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 text-tide-header-ink shadow-sm">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <Button type="button" variant="ghost" size="icon" disabled={pageStart === 0} onClick={() => go(pageStart - columns)} aria-label={t("planner:energy.twoAxis.reviewPrevious")} className="tide-glass-close h-11 w-11 shrink-0 rounded-full text-tide-header-ink hover:text-tide-header-ink disabled:opacity-40"><ChevronLeft className="h-6 w-6" aria-hidden="true" /></Button>
          <div className="flex max-w-[60%] gap-1.5 overflow-hidden" aria-hidden="true">
            {Array.from({ length: Math.ceil(concepts.length / columns) }, (_, page) => <span key={page} className={cn(page === Math.floor(pageStart / columns) ? "h-2 w-6 rounded-full bg-tide-paper-accent" : "h-2 w-2 rounded-full bg-tide-header-ink/35")} />)}
          </div>
          <Button type="button" variant="ghost" size="icon" disabled={pageStart + columns >= concepts.length} onClick={() => go(pageStart + columns)} aria-label={t("planner:energy.twoAxis.reviewNext")} className="tide-glass-close h-11 w-11 shrink-0 rounded-full text-tide-header-ink hover:text-tide-header-ink disabled:opacity-40"><ChevronRight className="h-6 w-6" aria-hidden="true" /></Button>
        </div>
      </footer>
    </div>,
    document.body,
  );
}