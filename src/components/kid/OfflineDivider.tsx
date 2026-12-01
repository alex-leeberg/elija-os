/**
 * Flugmodus-Garantie: the thin line between the Now stage and the next
 * activities doubles as the offline loading bar. Dashed while pictures, voice
 * and today's plan are still being stored; solid at 100 %. A tap shows a small
 * badge at the end of the line for a few seconds (green plane + tick when
 * ready, grey plane + spinner + percent while loading). Presentation only.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Loader2, Plane } from "lucide-react";

import { dividerDash } from "@elija-os/core/offline/readiness";
import { useOfflinePercent } from "@/lib/offline/offlineReadinessStore";
import { cn } from "@/lib/utils";

const BADGE_MS = 3000;

export function OfflineDivider() {
  const { t } = useTranslation(["live"]);
  const percent = useOfflinePercent();
  const ready = percent >= 100;
  const [badge, setBadge] = useState(false);
  const timer = useRef<number | null>(null);
  const prevReady = useRef(ready);

  const flash = () => {
    setBadge(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setBadge(false), BADGE_MS);
  };
  // Reaching 100 % in this session shows the green plane once by itself.
  useEffect(() => {
    if (ready && !prevReady.current) flash();
    prevReady.current = ready;
  }, [ready]);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  const { dash, gap } = dividerDash(percent);
  const line = (dir: "90deg" | "180deg") =>
    gap === 0
      ? "var(--elija-line)"
      : `repeating-linear-gradient(${dir}, var(--elija-line) 0 ${dash}px, transparent ${dash}px ${dash + gap}px)`;

  return (
    <>
      <button
        type="button"
        onClick={flash}
        aria-label={t("live:offline.dividerAria")}
        className="absolute inset-x-0 top-0 z-20 h-6 -translate-y-1/2 focus-visible:outline-none md:inset-x-auto md:inset-y-0 md:left-0 md:h-auto md:w-6 md:-translate-x-1/2 md:translate-y-0"
      >
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-px md:hidden" style={{ background: line("90deg") }} />
        <span aria-hidden className="absolute inset-y-0 left-1/2 hidden w-px md:block" style={{ background: line("180deg") }} />
      </button>
      <span
        role="status"
        aria-hidden={!badge}
        aria-live="polite"
        className={cn(
          "pointer-events-none absolute right-3 top-2 z-20 flex h-8 items-center gap-1.5 rounded-full border border-elija-line/60 bg-elija-void/85 px-3 text-sm font-semibold transition-opacity duration-300 motion-reduce:transition-none md:bottom-4 md:left-3 md:right-auto md:top-auto",
          badge ? "opacity-100" : "opacity-0",
          ready ? "text-elija-safe" : "text-elija-foreground/70",
        )}
      >
        {/* Content stays mounted so the fade-out runs instead of vanishing. */}
        {ready ? (
            <>
              <Plane className="h-4 w-4" aria-hidden />
              <Check className="h-4 w-4" aria-hidden strokeWidth={3} />
              <span className="sr-only">{t("live:offline.readyAria")}</span>
            </>
          ) : (
            <>
              <Plane className="h-4 w-4" aria-hidden />
              <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />
              <span aria-label={t("live:offline.loadingAria", { percent })}>{percent} %</span>
            </>
          )}
      </span>
    </>
  );
}
