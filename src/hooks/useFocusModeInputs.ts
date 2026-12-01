import { useEffect, useState } from "react";

/**
 * Should text inputs open the fullscreen "Focus Mode" overlay instead of
 * editing inline?
 *
 * True only on narrow, coarse-pointer devices — i.e. exactly where the
 * on-screen keyboard occludes bottom-anchored drawers. Always false during SSR
 * and the first client paint, so prerendered markup and desktop both render the
 * plain inline input with no hydration flash.
 */
const MOBILE_QUERY = "(max-width: 767px), (pointer: coarse)";

export function useFocusModeInputs(): boolean {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia(MOBILE_QUERY);
    const update = () => setEnabled(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  return enabled;
}
