import { useEffect, useState } from "react";

/**
 * True on devices driven by a mouse or trackpad (`hover: hover` + `pointer:
 * fine`), false on touch.
 *
 * Vaul captures pointer drags on its content, which on desktop means the wheel
 * still works but a click-drag inside a scroll area moves the sheet instead of
 * the text. Marking a scroll container `data-vaul-no-drag` fixes that — but the
 * SAME attribute broke native momentum scrolling on iOS, so it must only be set
 * for fine pointers. Hydration-safe: starts `false` and upgrades in an effect.
 */
export function useFinePointer(): boolean {
  const [fine, setFine] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const query = window.matchMedia("(hover: hover) and (pointer: fine)");
    setFine(query.matches);
    const onChange = (event: MediaQueryListEvent) => setFine(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return fine;
}

/**
 * Spread onto a drawer's scroll container: releases it from Vaul's drag capture
 * on desktop only, so wheel/trackpad scrolling works without holding a button.
 */
export function noDragProps(fine: boolean): { "data-vaul-no-drag"?: true } {
  return fine ? { "data-vaul-no-drag": true } : {};
}
