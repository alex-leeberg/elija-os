import { useCallback, useEffect, useRef } from "react";

/**
 * Phase 5 — Long-press gesture (500ms default), cancel-on-move.
 *
 * Returns pointer handlers you spread onto the press target. The host element
 * MUST also carry `style={{ touchAction: "none", userSelect: "none",
 * WebkitUserSelect: "none" }}` (or equivalent class) so iOS / Android don't
 * hijack the gesture for text selection or native scrolling.
 *
 * Pointer events are used (not touchstart) so it works for mouse + touch +
 * pen alike. Move threshold is 8px in any direction.
 */
export type LongPressHandlers = {
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: (e: React.PointerEvent) => void;
  onPointerCancel: (e: React.PointerEvent) => void;
  onPointerLeave: (e: React.PointerEvent) => void;
};

export function useLongPress(
  onLongPress: () => void,
  opts: { delayMs?: number; moveThresholdPx?: number } = {},
): LongPressHandlers {
  const delay = opts.delayMs ?? 500;
  const moveThreshold = opts.moveThresholdPx ?? 8;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);
  const onLongPressRef = useRef(onLongPress);
  onLongPressRef.current = onLongPress;

  const clear = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
  }, []);

  useEffect(() => () => clear(), [clear]);

  return {
    onPointerDown: (e) => {
      firedRef.current = false;
      startRef.current = { x: e.clientX, y: e.clientY };
      clear();
      timerRef.current = setTimeout(() => {
        firedRef.current = true;
        onLongPressRef.current();
      }, delay);
    },
    onPointerMove: (e) => {
      const start = startRef.current;
      if (!start) return;
      const dx = Math.abs(e.clientX - start.x);
      const dy = Math.abs(e.clientY - start.y);
      if (dx > moveThreshold || dy > moveThreshold) clear();
    },
    onPointerUp: () => clear(),
    onPointerCancel: () => clear(),
    onPointerLeave: () => clear(),
  };
}

/** Helper: was the most recent click triggered AFTER a long-press fire?
 *  Use via a ref guard at the call site to suppress the trailing click. */
export function isFromLongPress(target: { current: boolean }): boolean {
  if (target.current) {
    target.current = false;
    return true;
  }
  return false;
}
