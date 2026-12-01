import { useEffect } from "react";

/**
 * While the Kid View is mounted: no pinch/double-tap zoom, no text selection,
 * no long-press callout. Only buttons react; a tap anywhere else does nothing.
 * iPad Safari ignores `user-scalable=no`, so gesture/multi-touch events are
 * also cancelled directly.
 */
export function useKidNoGesture(active = true, hideParent = false): void {
  useEffect(() => {
    if (!active || typeof document === "undefined") return;
    const html = document.documentElement;
    html.classList.add("kid-no-gesture");

    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const prevViewport = meta?.getAttribute("content") ?? null;
    if (meta && prevViewport) {
      const base = prevViewport
        .split(",")
        .map((p) => p.trim())
        .filter((p) => p && !/^(maximum-scale|minimum-scale|user-scalable)/.test(p));
      meta.setAttribute("content", [...base, "maximum-scale=1", "minimum-scale=1", "user-scalable=no"].join(", "));
    }

    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const prevTheme = themeMeta?.getAttribute("content") ?? null;
    const voidColor = getComputedStyle(html).getPropertyValue("--color-elija-void").trim();
    if (themeMeta && voidColor) themeMeta.setAttribute("content", voidColor);

    const block = (e: Event) => e.preventDefault();
    const multiTouch = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    let lastTouchEnd = 0;
    const doubleTap = (e: TouchEvent) => {
      const now = Date.now();
      const target = e.target as HTMLElement | null;
      if (now - lastTouchEnd < 300 && !target?.closest("input, textarea")) e.preventDefault();
      lastTouchEnd = now;
    };
    const opts: AddEventListenerOptions = { passive: false };
    document.addEventListener("gesturestart", block, opts);
    document.addEventListener("gesturechange", block, opts);
    document.addEventListener("touchmove", multiTouch, opts);
    document.addEventListener("touchend", doubleTap, opts);

    // Shake-to-undo only appears when an editable field left undo history:
    // leave any focused parent field so no new undo steps are created.
    const focused = document.activeElement as HTMLElement | null;
    if (focused && focused !== document.body && typeof focused.blur === "function") focused.blur();

    // A stray selection makes iOS scroll the parent page behind the Kid View,
    // which then peeks through the status-bar strip. Clear it and pin scroll.
    const isEditable = (n: Node | null) =>
      !!(n && (n instanceof Element ? n : n.parentElement)?.closest("input, textarea, [contenteditable='true']"));
    const clearSelection = () => {
      // Input/textarea carets are not DOM ranges (anchorNode is the body), so a
      // focused field must short-circuit — clearing killed the iOS caret per key.
      if (isEditable(document.activeElement)) return;
      const sel = document.getSelection();
      if (sel && sel.rangeCount > 0 && !isEditable(sel.anchorNode)) sel.removeAllRanges();
    };
    clearSelection();
    document.addEventListener("selectionchange", clearSelection);
    // Embedded over Parent Live: the parent page stays mounted (live data keeps
    // running) but is hidden and inert, so nothing behind can be selected,
    // tapped or scrolled into the status-bar strip.
    const shell = hideParent ? document.querySelector<HTMLElement>("[data-parent-shell]") : null;
    if (shell) {
      shell.inert = true;
      html.classList.add("kid-parent-hidden");
    }

    return () => {
      html.classList.remove("kid-no-gesture");
      if (meta && prevViewport) meta.setAttribute("content", prevViewport);
      if (themeMeta && prevTheme !== null) themeMeta.setAttribute("content", prevTheme);
      document.removeEventListener("gesturestart", block);
      document.removeEventListener("gesturechange", block);
      document.removeEventListener("touchmove", multiTouch);
      document.removeEventListener("touchend", doubleTap);
      document.removeEventListener("selectionchange", clearSelection);
      if (shell) {
        shell.inert = false;
        html.classList.remove("kid-parent-hidden");
      }
    };
  }, [active, hideParent]);
}
