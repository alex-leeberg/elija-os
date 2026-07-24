/**
 * JumpToNowChip — floating "Jump to now" button.
 *
 * Robust strategy: a scroll/resize listener inspects the bounding rects of
 * every matching anchor on each tick (rAF-throttled). The chip is shown
 * when NO anchor is within the comfortable viewport band AND the
 * end-of-timeline sentinel is not in view. This avoids IntersectionObserver
 * quirks (timing, rootMargin math, observe-on-mount races).
 */
import { ArrowDown, Clock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

export type JumpToNowChipProps = {
  anchorSelector?: string;
  fallbackSelectors?: string[];
  endSelector?: string;
  className?: string;
};

function anyAnchorInView(selectors: string[]): boolean {
  const vh = window.innerHeight || document.documentElement.clientHeight;
  // "Comfortable band" — anchor counts as visible only if its center is in
  // the middle 75% of the viewport, matching the user's mental model of
  // "I can see what's happening now".
  const topBand = vh * 0.1;
  const bottomBand = vh * 0.85;
  for (const sel of selectors) {
    const nodes = document.querySelectorAll(sel);
    if (nodes.length === 0) continue;
    for (const node of Array.from(nodes)) {
      const r = (node as HTMLElement).getBoundingClientRect();
      if (r.height === 0 && r.width === 0) continue;
      const center = r.top + r.height / 2;
      if (center >= topBand && center <= bottomBand) return true;
    }
    // Stop after the first selector that produced nodes.
    return false;
  }
  return false; // No anchors anywhere → show the chip (still gated by end-sentinel).
}

function endSentinelInView(selector: string): boolean {
  const el = document.querySelector(selector) as HTMLElement | null;
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const vh = window.innerHeight || document.documentElement.clientHeight;
  return r.top < vh * 0.85 && r.bottom > 0;
}

export function JumpToNowChip({
  anchorSelector = '[data-now-anchor="true"]',
  fallbackSelectors = ['[data-now-divider="true"]'],
  endSelector = '[data-timeline-end="true"]',
  className,
}: JumpToNowChipProps) {
  const { t } = useTranslation(["planner"]);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const selectors = [anchorSelector, ...fallbackSelectors];
    let raf = 0;
    let cancelled = false;

    function tick() {
      raf = 0;
      if (cancelled) return;
      const anchorOk = anyAnchorInView(selectors);
      const endOk = endSentinelInView(endSelector);
      setVisible(!anchorOk && !endOk);
    }

    function schedule() {
      if (raf) return;
      raf = window.requestAnimationFrame(tick);
    }

    // Initial computation (after a frame so the DOM is laid out).
    schedule();

    window.addEventListener("scroll", schedule, { passive: true, capture: true });
    window.addEventListener("resize", schedule, { passive: true });

    // Re-evaluate when rows mount/unmount (post-midnight, AI fills, drops).
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });

    // Heartbeat for the case where neither scroll nor mutation fires (e.g.
    // viewport stable, layout settles asynchronously).
    const heartbeat = window.setInterval(schedule, 1000);

    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule, { capture: true } as EventListenerOptions);
      window.removeEventListener("resize", schedule);
      mo.disconnect();
      window.clearInterval(heartbeat);
    };
  }, [anchorSelector, fallbackSelectors, endSelector]);

  const handleJump = useCallback(() => {
    const selectors = [anchorSelector, ...fallbackSelectors];
    for (const sel of selectors) {
      const el = document.querySelector(sel) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    }
  }, [anchorSelector, fallbackSelectors]);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={handleJump}
      className={cn(
        "fixed bottom-[calc(7rem+env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2",
        "inline-flex items-center gap-1.5 rounded-full",
        "bg-primary/90 px-4 py-2 text-xs font-semibold text-primary-foreground backdrop-blur-md",
        "shadow-xl shadow-primary/30 ring-1 ring-primary/40 transition-all",
        "hover:bg-primary active:scale-95",
        "animate-in fade-in slide-in-from-bottom-2",
        className,
      )}
      aria-label={t("planner:nowLine.jumpAria", { defaultValue: "Jump to now" })}
    >
      <Clock className="h-3.5 w-3.5" aria-hidden />
      {t("planner:nowLine.jumpLabel", { defaultValue: "Jump to now" })}
      <ArrowDown className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}
