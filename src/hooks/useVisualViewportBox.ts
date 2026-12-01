import { useEffect, useState } from "react";

import {
  focusOverlayGeometry,
  type FocusOverlayGeometry,
} from "@elija-os/core/ui/focusViewport";

/**
 * Live fixed-position box matching the *visual* viewport (the area actually
 * visible above the on-screen keyboard). Anchoring an overlay to this box makes
 * keyboard occlusion structurally impossible — see `focusViewport.ts`.
 */
export function useVisualViewportBox(active: boolean): FocusOverlayGeometry {
  const [box, setBox] = useState<FocusOverlayGeometry>(() =>
    focusOverlayGeometry(null, 0),
  );

  useEffect(() => {
    if (!active || typeof window === "undefined") return;

    const read = () => {
      const vv = window.visualViewport;
      setBox(
        focusOverlayGeometry(
          vv ? { offsetTop: vv.offsetTop, offsetLeft: vv.offsetLeft, height: vv.height } : null,
          window.innerHeight,
        ),
      );
    };

    read();
    const vv = window.visualViewport;
    vv?.addEventListener("resize", read);
    vv?.addEventListener("scroll", read);
    window.addEventListener("orientationchange", read);
    return () => {
      vv?.removeEventListener("resize", read);
      vv?.removeEventListener("scroll", read);
      window.removeEventListener("orientationchange", read);
    };
  }, [active]);

  return box;
}
