/**
 * JumpToNowChip — floating "Jump to now" button.
 *
 * Robust strategy: a scroll/resize listener inspects the bounding rects of
 * every matching anchor on each tick (rAF-throttled). The chip is shown
 * when NO anchor is within the comfortable viewport band AND the
 * end-of-timeline sentinel is not in view. This avoids IntersectionObserver
 * quirks (timing, rootMargin math, observe-on-mount races).
 */
import { JUMP_TO_NOW_EVENT } from "@/lib/live/useParentTalkDrawer";
import { Clock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";
import { scrollParentOf } from "@/lib/admin/toolboxCollapse";
import { liveNowDockDistance, liveNowTargetTop } from "@/lib/planner/liveNavi";

export type JumpToNowChipProps = {
  anchorSelector?: string;
  fallbackSelectors?: string[];
  endSelector?: string;
  className?: string;
  rootId?: string;
};

function queryRoot(rootId?: string): ParentNode {
  return (rootId ? document.getElementById(rootId) : null) ?? document;
}

function anyAnchorInView(selectors: string[], root: ParentNode): boolean {
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const sticky = document.querySelector<HTMLElement>("[data-planner-toolbox]");
  const topBand = liveNowTargetTop(sticky?.getBoundingClientRect().bottom ?? 0, vh) - 32;
  const bottomBand = vh * 0.85;
  for (const sel of selectors) {
    const nodes = root.querySelectorAll(sel);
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

function endSentinelInView(selector: string, root: ParentNode): boolean {
  const el = root.querySelector(selector) as HTMLElement | null;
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
  rootId,
}: JumpToNowChipProps) {
  const { t } = useTranslation(["planner"]);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const selectors = [anchorSelector, ...fallbackSelectors];
    const root = queryRoot(rootId);
    let raf = 0;
    let cancelled = false;

    function tick() {
      raf = 0;
      if (cancelled) return;
      // No anchor in the DOM → nothing to jump to; the chip must stay hidden
      // (a day whose rows are all completed has no "now" target).
      const hasAnchor = selectors.some((sel) => root.querySelector(sel) !== null);
      const anchorOk = anyAnchorInView(selectors, root);
      const endOk = endSentinelInView(endSelector, document);
      setVisible(hasAnchor && !anchorOk && !endOk);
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
    mo.observe(root, { childList: true, subtree: true });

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
  }, [anchorSelector, fallbackSelectors, endSelector, rootId]);

  const handleJump = useCallback(() => {
    const selectors = [anchorSelector, ...fallbackSelectors];
    const root = queryRoot(rootId);
    for (const sel of selectors) {
      const el = root.querySelector(sel) as HTMLElement | null;
      if (el) {
        const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        // Live: aim the Now box's top exactly at the toolbox's bottom so the
        // jump always ends docked; elsewhere keep the comfortable band.
        const episode = (el.closest("[data-now-episode]") ?? root.querySelector("[data-now-episode]")) as HTMLElement | null;
        const target = episode ?? el;
        const distanceNow = () => {
          const sticky = document.querySelector<HTMLElement>("[data-planner-toolbox]");
          const bottom = sticky?.getBoundingClientRect().bottom ?? 0;
          return episode
            ? liveNowDockDistance(target.getBoundingClientRect().top, bottom)
            : target.getBoundingClientRect().top - liveNowTargetTop(bottom, window.innerHeight);
        };
        const scroller = scrollParentOf(el);
        const scrollByDist = (d: number, smooth: boolean) => {
          if (scroller) scroller.scrollTo({ top: scroller.scrollTop + d, behavior: smooth ? "smooth" : "auto" });
          else window.scrollBy({ top: d, behavior: smooth ? "smooth" : "auto" });
        };
        window.dispatchEvent(new Event("planner-targeted-scroll"));
        scrollByDist(distanceNow(), !reduceMotion);
        if (episode) {
          // One settle pass after the smooth scroll: sticky layout can shift by
          // a few pixels on the way, which used to leave a visible gap.
          window.setTimeout(() => {
            const d = distanceNow();
            if (Math.abs(d) > 0.5) scrollByDist(d, false);
          }, reduceMotion ? 50 : 650);
        }
        return;
      }
    }
  }, [anchorSelector, fallbackSelectors, rootId]);

  useEffect(() => {
    const onJump = () => handleJump();
    window.addEventListener(JUMP_TO_NOW_EVENT, onJump);
    return () => window.removeEventListener(JUMP_TO_NOW_EVENT, onJump);
  }, [handleJump]);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={handleJump}
      className={cn(
        "fixed bottom-[calc(7rem+env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2",
        "inline-flex items-center gap-1.5 rounded-full",
        "bg-primary/90 px-4 py-2 text-sm font-semibold text-primary-foreground backdrop-blur-md",
        "shadow-xl shadow-primary/30 ring-1 ring-primary/40 transition-all",
        "hover:bg-primary active:scale-95",
        "animate-in fade-in slide-in-from-bottom-2",
        className,
      )}
      aria-label={t("planner:nowLine.jumpAria", { defaultValue: "Jump to now" })}
    >
      <Clock className="h-3.5 w-3.5" aria-hidden />
      {t("planner:nowLine.jumpLabel", { defaultValue: "Jump to now" })}
    </button>
  );
}
