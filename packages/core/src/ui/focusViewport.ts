/**
 * focusViewport — geometry for the fullscreen "Focus Mode" text editor.
 *
 * Mobile browsers expose two viewports: the *layout* viewport (never shrinks
 * for the on-screen keyboard) and the *visual* viewport (does shrink). A
 * bottom-anchored fixed element (`bottom: 0`) resolves against the layout
 * viewport, so the keyboard covers it — shrinking its height only moves the
 * top edge down and changes nothing about the occlusion.
 *
 * The permanent fix is to anchor to the visual viewport *top* and adopt its
 * height: the overlay then *is* the visible area and cannot be occluded.
 */

export type VisualViewportMetrics = {
  /** `visualViewport.offsetTop` — how far the visual viewport is scrolled down. */
  offsetTop: number;
  /** `visualViewport.height` — visible height, shrinks for the keyboard. */
  height: number;
  /** `visualViewport.offsetLeft`. */
  offsetLeft?: number;
};

export type FocusOverlayGeometry = {
  top: number;
  left: number;
  height: number;
};

/**
 * Resolve the fixed-position box for the focus overlay. `null` metrics (no
 * VisualViewport API, or SSR) fall back to a full-viewport box at the origin.
 */
export function focusOverlayGeometry(
  metrics: VisualViewportMetrics | null | undefined,
  fallbackHeight = 0,
): FocusOverlayGeometry {
  if (!metrics || !Number.isFinite(metrics.height) || metrics.height <= 0) {
    return { top: 0, left: 0, height: Math.max(0, fallbackHeight) };
  }
  return {
    top: Math.max(0, Math.round(metrics.offsetTop || 0)),
    left: Math.max(0, Math.round(metrics.offsetLeft || 0)),
    height: Math.round(metrics.height),
  };
}

/** True when the keyboard (or other UA widget) is occluding the layout viewport. */
export function isKeyboardOccluding(
  metrics: VisualViewportMetrics | null | undefined,
  layoutHeight: number,
  threshold = 80,
): boolean {
  if (!metrics || !Number.isFinite(metrics.height)) return false;
  return layoutHeight - metrics.height - (metrics.offsetTop || 0) > threshold;
}
