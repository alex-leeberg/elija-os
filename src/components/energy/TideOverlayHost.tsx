import { LightCloseButton } from "@/components/ui/light-close-button";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";

import { TideArticle } from "@/components/energy/TideArticle";
import { TideHeaderActions } from "@/components/energy/TideHeaderActions";
import { LegalSurfaceHeader } from "@/components/legal/LegalSurfaceHeader";
import { Button } from "@/components/ui/button";
import { closeTideOverlay, useTideOverlay } from "@/lib/energy/tideOverlayStore";
import { useRegisterPublicOverlay } from "@/lib/overlays/publicOverlayStack";
import { useStudyOverlay } from "@/lib/science/studyOverlayStore";
import { fetchScienceHubFn } from "@/server/science.functions";
import type { ScienceStudyPayload } from "@/server/science.server";

export function TideOverlayHost() {
  const open = useTideOverlay((state) => state.open);
  const section = useTideOverlay((state) => state.section);
  const scrollRef = useRef<HTMLDivElement>(null);
  const studyOpen = useStudyOverlay((state) => state.slug !== null);
  const { t, i18n } = useTranslation(["planner", "demo"]);
  const load = useServerFn(fetchScienceHubFn);
  const [studies, setStudies] = useState<ScienceStudyPayload[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const locale = i18n.resolvedLanguage === "en" ? "en" : "de";

  useRegisterPublicOverlay("tide", open);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    load({ data: { locale, accessToken: null } })
      .then((result) => { if (!cancelled) setStudies(result.studies as ScienceStudyPayload[]); })
      .catch(() => { if (!cancelled) setStudies([]); });
    return () => { cancelled = true; };
  }, [load, locale, open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !studyOpen) { event.stopPropagation(); closeTideOverlay(); return; }
      if (event.key !== "Tab" || studyOpen) return;
      const root = rootRef.current;
      if (!root) return;
      const focusable = Array.from(root.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("keydown", onKey, true); document.body.style.overflow = overflow; previous?.focus?.(); };
  }, [open, studyOpen]);

  useEffect(() => {
    if (!open) return;
    const isolate = (event: Event) => {
      const root = rootRef.current;
      if (root && event.target instanceof Node && root.contains(event.target)) event.stopPropagation();
    };
    const options = { capture: true } as const;
    window.addEventListener("touchstart", isolate, options);
    window.addEventListener("touchmove", isolate, options);
    window.addEventListener("wheel", isolate, options);
    return () => { window.removeEventListener("touchstart", isolate, options); window.removeEventListener("touchmove", isolate, options); window.removeEventListener("wheel", isolate, options); };
  }, [open]);

  useEffect(() => {
    if (!open || !section) return;
    // Two frames: the article mounts first, then we can measure the chapter.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const scroller = scrollRef.current;
        const target = scroller?.querySelector<HTMLElement>(`[data-tide-section="${section}"]`);
        if (scroller && target) scroller.scrollTop = target.offsetTop;
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, section]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div ref={rootRef} role="dialog" aria-modal="true" aria-label={t("planner:tidePage.title")} style={{ pointerEvents: "auto" }} className="pointer-events-auto fixed inset-0 z-[176] flex flex-col bg-tide-deep">
      <div className="sticky top-0 z-20 bg-tide-sky-header shadow-sm">
        <LegalSurfaceHeader title={t("planner:tidePage.navTitle")} action="none" titleAs="div" localeMode="inPlace" titleClassName="max-[390px]:hidden" className="border-tide-header-line bg-transparent [&_div]:text-sm [&_div]:text-tide-header-ink max-[390px]:gap-1 max-[390px]:px-2 sm:[&_div]:text-base" actionsSlot={<TideHeaderActions locale={locale} studies={studies} />} closeSlot={<LightCloseButton ref={closeRef} onClick={closeTideOverlay} label={t("demo:contextDoor.close")} className="text-tide-header-ink" />} />
      </div>
      <div ref={scrollRef} style={{ touchAction: "pan-y" }} className="relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain"><TideArticle studies={studies} surface="overlay" onClose={closeTideOverlay} /></div>
    </div>,
    document.body,
  );
}