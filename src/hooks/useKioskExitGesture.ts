/**
 * useKioskExitGesture — React wrapper around `createKioskExitMachine`.
 *
 * Exposes pointer handlers to spread onto the hit target plus a
 * `progress` value (0..1) for the visual long-press ring. The underlying
 * state machine is pure and unit-tested in
 * `src/lib/kiosk/kioskExitMachine.test.ts`.
 */
import { useEffect, useMemo, useRef, useState } from "react";

import {
  createKioskExitMachine,
  type KioskExitMachine,
} from "@/lib/kiosk/kioskExitMachine";

export type UseKioskExitGestureResult = {
  progress: number;
  handlers: {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerLeave: () => void;
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerCancel: () => void;
    onClick: (event: React.MouseEvent<HTMLElement>) => void;
    onTouchEnd: (event: React.TouchEvent<HTMLElement>) => void;
  };
};

export function useKioskExitGesture(
  onExit: () => void,
  options?: {
    /**
     * How long the control must be held (ms). `0` means a single tap exits
     * immediately — the default for a parent's phone. Omitted ⇒ legacy 8s.
     */
    longPressMs?: number;
    /**
     * A short tap on the same control. Given, the control carries two
     * meanings: short = this action (the child's), long = leave the kid view.
     * The multi-tap exit shortcut is switched off then, so a child tapping
     * repeatedly can never fall out of the kid view.
     */
    onShortPress?: () => void;
    /**
     * Finger tolerance (px). Given, leaving the button does not cancel the
     * hold; only moving further than this outside its rect does.
     */
    slopPx?: number;
  },
): UseKioskExitGestureResult {
  const [progress, setProgress] = useState(0);
  const longPressMs = options?.longPressMs;
  const shortPress = options?.onShortPress;
  const slopPx = options?.slopPx;
  const rectRef = useRef<DOMRect | null>(null);
  const hasShortPress = Boolean(shortPress) && longPressMs !== 0;

  // Keep callbacks fresh without rebuilding the machine.
  const onExitRef = useRef(onExit);
  useEffect(() => {
    onExitRef.current = onExit;
  }, [onExit]);
  const onShortPressRef = useRef(shortPress);
  useEffect(() => {
    onShortPressRef.current = shortPress;
  }, [shortPress]);

  const machine = useMemo<KioskExitMachine>(
    () =>
      createKioskExitMachine({
        // Zero hold time = tap-to-exit; keep the 8-tap safety net otherwise.
        ...(longPressMs === 0
          ? { tapCount: 1, longPressMs: 1 }
          : longPressMs !== undefined
            ? { longPressMs }
            : {}),
        // A shared control never exits by tap counting — only by holding.
        ...(hasShortPress
          ? {
              tapCount: Number.POSITIVE_INFINITY,
              rearm: true,
              onShortPress: () => onShortPressRef.current?.(),
            }
          : {}),
        onExit: () => {
          // Defer to the next tick so the native pointerup/click events
          // fully resolve on this DOM node before the overlay unmounts.
          // Without this, the synthetic event can bleed through to the
          // admin DropdownMenu trigger sitting underneath.
          window.setTimeout(() => onExitRef.current(), 50);
        },
        onProgress: (p) => setProgress(p),
      }),
    [longPressMs, hasShortPress],
  );



  // Tick at ~30fps while mounted so long-press progress + idle reset
  // are evaluated even when the user is holding still.
  useEffect(() => {
    const id = window.setInterval(() => machine.tick(), 33);
    return () => window.clearInterval(id);
  }, [machine]);

  const handlers = useMemo(
    () => ({
      onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
        try {
          event.currentTarget.setPointerCapture?.(event.pointerId);
        } catch {
          /* noop */
        }
        rectRef.current = event.currentTarget.getBoundingClientRect();
        machine.onTap();
        machine.onPressStart();
      },
      onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
        event.preventDefault();
        event.stopPropagation();
        try {
          event.currentTarget.releasePointerCapture?.(event.pointerId);
        } catch {
          /* noop */
        }
        machine.onPressEnd();
      },
      onPointerLeave: () => {
        if (slopPx === undefined) machine.onLeave();
      },
      onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
        const r = rectRef.current;
        if (slopPx === undefined || !r) return;
        const dx = Math.max(r.left - event.clientX, 0, event.clientX - r.right);
        const dy = Math.max(r.top - event.clientY, 0, event.clientY - r.bottom);
        if (Math.hypot(dx, dy) > slopPx) {
          rectRef.current = null;
          machine.onLeave();
        }
      },
      onPointerCancel: () => machine.onLeave(),
      onClick: (event: React.MouseEvent<HTMLElement>) => {
        event.preventDefault();
        event.stopPropagation();
      },
      onTouchEnd: (event: React.TouchEvent<HTMLElement>) => {
        event.preventDefault();
        event.stopPropagation();
      },
    }),
    [machine, slopPx],
  );

  return { progress, handlers };
}
