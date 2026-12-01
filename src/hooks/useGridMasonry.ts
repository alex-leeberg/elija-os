import { useLayoutEffect, useRef } from "react";

/**
 * Masonry on top of CSS grid: each direct child spans as many tiny rows as its
 * height needs, so cards of different heights stack without holes while CSS
 * `order` and `col-span` keep working. Only active from `minWidth` up.
 */
export function useGridMasonry<T extends HTMLElement>(minWidth = 768, rowUnit = 4, gap = 16) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined") return;
    const mq = window.matchMedia(`(min-width: ${minWidth}px)`);
    const layout = () => {
      const kids = Array.from(el.children) as HTMLElement[];
      if (!mq.matches) {
        el.style.gridAutoRows = "";
        el.style.rowGap = "";
        kids.forEach((k) => (k.style.gridRowEnd = ""));
        return;
      }
      el.style.gridAutoRows = `${rowUnit}px`;
      el.style.rowGap = "0px";
      kids.forEach((k) => {
        k.style.alignSelf = "start";
        const h = k.getBoundingClientRect().height;
        k.style.gridRowEnd = h > 0 ? `span ${Math.ceil((h + gap) / rowUnit)}` : "";
      });
    };
    const ro = new ResizeObserver(() => requestAnimationFrame(layout));
    const observeKids = () => {
      ro.disconnect();
      ro.observe(el);
      Array.from(el.children).forEach((k) => ro.observe(k));
    };
    const mo = new MutationObserver(() => {
      observeKids();
      layout();
    });
    observeKids();
    mo.observe(el, { childList: true });
    mq.addEventListener("change", layout);
    layout();
    return () => {
      ro.disconnect();
      mo.disconnect();
      mq.removeEventListener("change", layout);
    };
  }, [minWidth, rowUnit, gap]);
  return ref;
}
