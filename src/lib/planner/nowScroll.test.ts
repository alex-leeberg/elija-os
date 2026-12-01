import { describe, expect, it } from "vitest";

import { nowAutoScrollKey, nowScrollBehavior, shouldAutoScrollToNow, shouldCorrectAutoScroll, shouldMagnetToNow } from "./nowScroll";

describe("now auto-scroll policy", () => {
  it("runs once for live and today's plan, never for nested or future plans", () => {
    const currentKey = nowAutoScrollKey("live", "2026-09-13");
    expect(
      shouldAutoScrollToNow({
        nested: false,
        mode: "live",
        dayClass: "today",
        completedKey: null,
        currentKey,
      }),
    ).toBe(true);
    expect(
      shouldAutoScrollToNow({
        nested: false,
        mode: "live",
        dayClass: "today",
        completedKey: currentKey,
        currentKey,
      }),
    ).toBe(false);
    expect(
      shouldAutoScrollToNow({
        nested: false,
        mode: "draft",
        dayClass: "future",
        completedKey: null,
        currentKey: nowAutoScrollKey("draft", "2026-09-14"),
      }),
    ).toBe(false);
    expect(
      shouldAutoScrollToNow({
        nested: true,
        mode: "live",
        dayClass: "today",
        completedKey: null,
        currentKey,
      }),
    ).toBe(false);
  });

  it("resets naturally when the day key changes", () => {
    const yesterday = nowAutoScrollKey("live", "2026-09-12");
    const today = nowAutoScrollKey("live", "2026-09-13");
    expect(yesterday).not.toBe(today);
    expect(
      shouldAutoScrollToNow({
        nested: false,
        mode: "live",
        dayClass: "today",
        completedKey: yesterday,
        currentKey: today,
      }),
    ).toBe(true);
  });

  it("resets when the live surface becomes visible again", () => {
    expect(nowAutoScrollKey("live", "2026-09-13", 0)).not.toBe(
      nowAutoScrollKey("live", "2026-09-13", 1),
    );
  });

  it("allows a bounded correction series after late layout movement", () => {
    expect(shouldCorrectAutoScroll({ distancePx: 80, correctionCount: 0, maxCorrections: 4 })).toBe(true);
    expect(shouldCorrectAutoScroll({ distancePx: 80, correctionCount: 4, maxCorrections: 4 })).toBe(false);
    expect(shouldCorrectAutoScroll({ distancePx: 20, correctionCount: 0, maxCorrections: 4 })).toBe(false);
  });

  it("uses instant scrolling when reduced motion is requested", () => {
    expect(nowScrollBehavior(true)).toBe("auto");
    expect(nowScrollBehavior(false)).toBe("smooth");
  });

  it("magnetizes only a nearby idle manual scroll", () => {
    const base = { thresholdPx: 180, dragging: false, toolboxMoving: false, targetedScroll: false, cooldownElapsed: true };
    expect(shouldMagnetToNow({ ...base, distancePx: 90 })).toBe(true);
    expect(shouldMagnetToNow({ ...base, distancePx: 260 })).toBe(false);
    expect(shouldMagnetToNow({ ...base, distancePx: 90, dragging: true })).toBe(false);
    expect(shouldMagnetToNow({ ...base, distancePx: 90, targetedScroll: true })).toBe(false);
    expect(shouldMagnetToNow({ ...base, distancePx: 90, cooldownElapsed: false })).toBe(false);
  });
});