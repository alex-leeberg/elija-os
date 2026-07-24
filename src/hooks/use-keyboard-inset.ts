import { useEffect, useState } from "react";

/**
 * Returns the number of pixels the on-screen keyboard (or any other UA chrome)
 * is occluding from the bottom of the layout viewport. Uses the VisualViewport
 * API; returns 0 on platforms that don't expose it.
 *
 * Apply as `paddingBottom` on a fixed-position container (e.g. a Vaul drawer)
 * so focused inputs stay above the iOS keyboard.
 */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;

    const update = () => {
      const occluded = window.innerHeight - vv.height - vv.offsetTop;
      setInset(occluded > 1 ? Math.round(occluded) : 0);
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  return inset;
}
