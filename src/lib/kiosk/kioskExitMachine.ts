/**
 * KioskExitMachine — pure state machine for the Kid View → Admin View
 * exit gesture. No React, no DOM — fully unit-testable.
 *
 * Two fire conditions:
 *   A) `tapCount` taps with no idle gap > `tapWindowMs` between taps.
 *   B) A single continuous press held ≥ `longPressMs`.
 *
 * Caller wires DOM pointer events to {onTap, onPressStart, onPressEnd,
 * onLeave} and ticks the machine (≥ every ~50ms) so long-press progress
 * and idle-reset can be evaluated against the injected time source.
 */

export type KioskExitMachineOptions = {
  /** Taps required to fire the exit. Default 8. */
  tapCount?: number;
  /** Max idle gap between taps before counter resets. Default 2500ms. */
  tapWindowMs?: number;
  /** Continuous press duration to fire the exit. Default 8000ms. */
  longPressMs?: number;
  /** Fired exactly once when either condition is satisfied. */
  onExit: () => void;
  /**
   * Optional: a press released BEFORE `longPressMs` was reached. This is how
   * one control can carry two meanings — a short tap for the child, a long
   * hold for the parent. Never fired once the exit fired.
   */
  onShortPress?: () => void;
  /**
   * Re-arm once the finger lifts after a fire. A toggle control (Pro mode)
   * stays mounted, so without this a second hold never fires again.
   */
  rearm?: boolean;

  /** Long-press progress in [0..1]. Reported on press start, tick, and release. */
  onProgress?: (progress: number) => void;
  /** Injected clock (testing). Defaults to Date.now. */
  now?: () => number;
};

export type KioskExitMachine = {
  onTap: () => void;
  onPressStart: () => void;
  onPressEnd: () => void;
  onLeave: () => void;
  tick: () => void;
  reset: () => void;
  /** Inspect for tests. */
  getState: () => { taps: number; pressing: boolean; fired: boolean };
};

export function createKioskExitMachine(
  opts: KioskExitMachineOptions,
): KioskExitMachine {
  const tapCount = opts.tapCount ?? 8;
  const tapWindowMs = opts.tapWindowMs ?? 2500;
  const longPressMs = opts.longPressMs ?? 8000;
  const now = opts.now ?? Date.now;

  let taps = 0;
  let lastTapAt = 0;
  let pressStartAt: number | null = null;
  let fired = false;
  let lastProgress = 0;

  function emitProgress(p: number) {
    if (p === lastProgress) return;
    lastProgress = p;
    opts.onProgress?.(p);
  }

  function fire() {
    if (fired) return;
    fired = true;
    emitProgress(0);
    opts.onExit();
  }

  function maybeIdleReset(t: number) {
    if (taps > 0 && t - lastTapAt > tapWindowMs) {
      taps = 0;
    }
  }

  return {
    onTap() {
      if (fired) return;
      const t = now();
      maybeIdleReset(t);
      taps += 1;
      lastTapAt = t;
      if (taps >= tapCount) fire();
    },
    onPressStart() {
      if (fired) return;
      pressStartAt = now();
      emitProgress(0);
    },
    onPressEnd() {
      const startedAt = pressStartAt;
      pressStartAt = null;
      emitProgress(0);
      if (fired) {
        if (opts.rearm) {
          fired = false;
          taps = 0;
        }
        return;
      }
      if (startedAt === null) return;
      if (opts.onShortPress && now() - startedAt < longPressMs) {
        opts.onShortPress();
      }
    },

    onLeave() {
      if (fired && opts.rearm) fired = false;
      taps = 0;
      pressStartAt = null;
      emitProgress(0);
    },
    tick() {
      if (fired) return;
      const t = now();
      maybeIdleReset(t);
      if (pressStartAt !== null) {
        const elapsed = t - pressStartAt;
        const progress = Math.max(0, Math.min(1, elapsed / longPressMs));
        emitProgress(progress);
        if (elapsed >= longPressMs) fire();
      }
    },
    reset() {
      taps = 0;
      lastTapAt = 0;
      pressStartAt = null;
      fired = false;
      emitProgress(0);
    },
    getState() {
      return { taps, pressing: pressStartAt !== null, fired };
    },
  };
}
