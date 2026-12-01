import { describe, expect, it } from "vitest";

import {
  canCompleteSlot,
  completionSlotGeometry,
  completionStepDelay,
  isNearSlot,
  resolveSlotPhase,
  selectSlotSound,
} from "./completionSlot";

describe("completionSlotGeometry", () => {
  it("targets the real dock mouth on a compact phone", () => {
    expect(completionSlotGeometry({ cardTop: 180, faceBottom: 620, slotTop: 700 })).toEqual({
      dropThreshold: 98,
      insertDistance: 540,
    });
  });

  it("keeps the gesture inside its calm minimum and maximum bounds", () => {
    expect(completionSlotGeometry({ cardTop: 100, faceBottom: 600, slotTop: 610 })).toEqual({
      dropThreshold: 72,
      insertDistance: 530,
    });
    expect(completionSlotGeometry({ cardTop: 100, faceBottom: 300, slotTop: 700 })).toEqual({
      dropThreshold: 190,
      insertDistance: 620,
    });
  });

  it("falls back safely when the browser measurement is incomplete", () => {
    expect(
      completionSlotGeometry({ cardTop: Number.NaN, faceBottom: 600, slotTop: 700 }),
    ).toEqual({ dropThreshold: 140, insertDistance: 300 });
  });
});

describe("canCompleteSlot", () => {
  const ready = { hasActiveItem: true, itemLocked: false, timerLocked: false, busy: false };

  it("allows the same completion path for a ready card", () => {
    expect(canCompleteSlot(ready)).toBe(true);
  });

  it("never lets the check bypass a timer, parent lock, missing item, or busy state", () => {
    expect(canCompleteSlot({ ...ready, timerLocked: true })).toBe(false);
    expect(canCompleteSlot({ ...ready, itemLocked: true })).toBe(false);
    expect(canCompleteSlot({ ...ready, hasActiveItem: false })).toBe(false);
    expect(canCompleteSlot({ ...ready, busy: true })).toBe(false);
  });
});

describe("completionStepDelay", () => {
  it("keeps the automatic path predictable and shortens it for reduced motion", () => {
    expect(completionStepDelay(false)).toBe(180);
    expect(completionStepDelay(true)).toBe(40);
  });
});

describe("resolveSlotPhase", () => {
  it("is closed while the card rests on the board", () => {
    expect(resolveSlotPhase({ dragging: false, nearSlot: false, completing: false })).toBe("closed");
  });

  it("peels when the child lifts the card", () => {
    expect(resolveSlotPhase({ dragging: true, nearSlot: false, completing: false })).toBe("peeled");
  });

  it("opens the flap once the card aims at the slot", () => {
    expect(resolveSlotPhase({ dragging: true, nearSlot: true, completing: false })).toBe("open");
  });

  it("completing always wins", () => {
    expect(resolveSlotPhase({ dragging: false, nearSlot: false, completing: true })).toBe("inserted");
  });
});

describe("selectSlotSound", () => {
  it("plays one fixed sound per forward step", () => {
    expect(selectSlotSound("closed", "peeled")).toBe("velcro");
    expect(selectSlotSound("peeled", "open")).toBe("latch");
    expect(selectSlotSound("open", "inserted")).toBe("clack");
  });

  it("stays silent when nothing changed", () => {
    expect(selectSlotSound("open", "open")).toBeNull();
  });

  it("stays silent going backwards (no noise toy)", () => {
    expect(selectSlotSound("open", "peeled")).toBeNull();
    expect(selectSlotSound("peeled", "closed")).toBeNull();
  });
});

describe("isNearSlot", () => {
  it("opens a little before the real drop threshold", () => {
    expect(isNearSlot(80, 140)).toBe(true);
    expect(isNearSlot(40, 140)).toBe(false);
  });

  it("is defensive about junk input", () => {
    expect(isNearSlot(Number.NaN, 140)).toBe(false);
    expect(isNearSlot(10, 0)).toBe(false);
  });
});
