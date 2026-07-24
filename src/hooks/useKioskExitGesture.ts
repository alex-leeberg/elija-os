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
    onPointerCancel: () => void;
    onClick: (event: React.MouseEvent<HTMLElement>) => void;
    onTouchEnd: (event: React.TouchEvent<HTMLElement>) => void;
  };
};

export function useKioskExitGesture(
  onExit: () => void,
): UseKioskExitGestureResult {
  const [progress, setProgress] = useState(0);

  // Keep onExit fresh without rebuilding the machine.
  const onExitRef = useRef(onExit);
  useEffect(() => {
    onExitRef.current = onExit;
  }, [onExit]);

  const machine = useMemo<KioskExitMachine>(
    () =>
      createKioskExitMachine({
        onExit: () => {
          // Defer to the next tick so the native pointerup/click events
          // fully resolve on this DOM node before the overlay unmounts.
          // Without this, the synthetic event can bleed through to the
          // admin DropdownMenu trigger sitting underneath.
          window.setTimeout(() => onExitRef.current(), 50);
        },
        onProgress: (p) => setProgress(p),
      }),
    [],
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
      onPointerLeave: () => machine.onLeave(),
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
    [machine],
  );

  return { progress, handlers };
}
