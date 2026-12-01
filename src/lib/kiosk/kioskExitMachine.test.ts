import { describe, expect, it, vi } from "vitest";

import { createKioskExitMachine } from "./kioskExitMachine";

describe("kioskExitMachine — tap condition", () => {
  it("fires after 8 taps within window", () => {
    const onExit = vi.fn();
    let t = 1_000;
    const m = createKioskExitMachine({ onExit, now: () => t });
    for (let i = 0; i < 8; i++) {
      m.onTap();
      t += 200; // 200ms per tap → 1.6s total, well within 2.5s
    }
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(m.getState().fired).toBe(true);
  });

  it("fires only once even after extra taps", () => {
    const onExit = vi.fn();
    let t = 1_000;
    const m = createKioskExitMachine({ onExit, now: () => t });
    for (let i = 0; i < 12; i++) {
      m.onTap();
      t += 100;
    }
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("resets the tap counter after a >2.5s idle gap", () => {
    const onExit = vi.fn();
    let t = 1_000;
    const m = createKioskExitMachine({ onExit, now: () => t });
    for (let i = 0; i < 7; i++) {
      m.onTap();
      t += 100;
    }
    expect(m.getState().taps).toBe(7);
    t += 3_000; // idle longer than tapWindowMs
    m.onTap();
    // first tap of the new burst → counter resets to 1 (idle reset
    // happens BEFORE the tap is counted)
    expect(m.getState().taps).toBe(1);
    expect(onExit).not.toHaveBeenCalled();
  });

  it("onLeave resets the tap counter", () => {
    const onExit = vi.fn();
    let t = 1_000;
    const m = createKioskExitMachine({ onExit, now: () => t });
    for (let i = 0; i < 7; i++) {
      m.onTap();
      t += 100;
    }
    m.onLeave();
    expect(m.getState().taps).toBe(0);
    m.onTap();
    expect(onExit).not.toHaveBeenCalled();
  });
});

describe("kioskExitMachine — long-press condition", () => {
  it("fires after the press is held ≥ 8s and tick runs", () => {
    const onExit = vi.fn();
    let t = 1_000;
    const m = createKioskExitMachine({ onExit, now: () => t });
    m.onPressStart();
    t += 8_000;
    m.tick();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("does NOT fire if the press is released before 8s", () => {
    const onExit = vi.fn();
    let t = 1_000;
    const m = createKioskExitMachine({ onExit, now: () => t });
    m.onPressStart();
    t += 5_000;
    m.tick();
    m.onPressEnd();
    t += 10_000;
    m.tick();
    expect(onExit).not.toHaveBeenCalled();
  });

  it("reports progress 0..1 across the long-press window", () => {
    const onExit = vi.fn();
    const progress: number[] = [];
    let t = 1_000;
    const m = createKioskExitMachine({
      onExit,
      onProgress: (p) => progress.push(p),
      now: () => t,
    });
    m.onPressStart();
    t += 4_000;
    m.tick();
    expect(progress.at(-1)).toBeCloseTo(0.5, 5);
    t += 4_000;
    m.tick();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("onLeave aborts an in-progress long-press", () => {
    const onExit = vi.fn();
    let t = 1_000;
    const m = createKioskExitMachine({ onExit, now: () => t });
    m.onPressStart();
    t += 6_000;
    m.onLeave();
    t += 10_000;
    m.tick();
    expect(onExit).not.toHaveBeenCalled();
    expect(m.getState().pressing).toBe(false);
  });
});

describe("kioskExitMachine — configuration", () => {
  it("respects custom tapCount/longPressMs", () => {
    const onExit = vi.fn();
    let t = 0;
    const m = createKioskExitMachine({
      onExit,
      tapCount: 3,
      longPressMs: 500,
      now: () => t,
    });
    m.onTap();
    t += 50;
    m.onTap();
    expect(onExit).not.toHaveBeenCalled();
    t += 50;
    m.onTap();
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});

describe("kioskExitMachine — shared control (short tap vs long hold)", () => {
  it("reports a short tap and still exits on a long hold", () => {
    const onExit = vi.fn();
    const onShortPress = vi.fn();
    let t = 0;
    const m = createKioskExitMachine({
      onExit,
      onShortPress,
      tapCount: Number.POSITIVE_INFINITY,
      longPressMs: 1000,
      now: () => t,
    });

    // Short tap: the child's action, never an exit.
    m.onPressStart();
    t += 120;
    m.onPressEnd();
    expect(onShortPress).toHaveBeenCalledTimes(1);
    expect(onExit).not.toHaveBeenCalled();

    // Tapping many times never falls out of the kid view.
    for (let i = 0; i < 12; i += 1) {
      t += 30;
      m.onTap();
    }
    expect(onExit).not.toHaveBeenCalled();

    // Long hold: the parent's exit, and no child action on release.
    m.onPressStart();
    t += 1100;
    m.tick();
    expect(onExit).toHaveBeenCalledTimes(1);
    m.onPressEnd();
    expect(onShortPress).toHaveBeenCalledTimes(1);
  });

  it("does not report a short tap when the pointer left the control", () => {
    const onShortPress = vi.fn();
    let t = 0;
    const m = createKioskExitMachine({ onExit: () => {}, onShortPress, longPressMs: 1000, now: () => t });
    m.onPressStart();
    t += 100;
    m.onLeave();
    m.onPressEnd();
    expect(onShortPress).not.toHaveBeenCalled();
  });

  it("re-arms a toggle control so a second and third hold fire again", () => {
    const onExit = vi.fn();
    let t = 0;
    const m = createKioskExitMachine({ onExit, onShortPress: () => {}, rearm: true, longPressMs: 2000, tapCount: Infinity, now: () => t });
    for (let i = 1; i <= 3; i += 1) {
      m.onPressStart();
      t += 2100;
      m.tick();
      expect(onExit).toHaveBeenCalledTimes(i);
      m.onPressEnd();
      t += 500;
    }
  });

  it("stays fired without rearm (overlay exit unmounts anyway)", () => {
    const onExit = vi.fn();
    let t = 0;
    const m = createKioskExitMachine({ onExit, longPressMs: 1000, now: () => t });
    m.onPressStart(); t += 1100; m.tick(); m.onPressEnd();
    m.onPressStart(); t += 1100; m.tick();
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});
