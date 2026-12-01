import { describe, expect, it } from "vitest";

import { focusOverlayGeometry, isKeyboardOccluding } from "./focusViewport";

describe("focusOverlayGeometry", () => {
  it("falls back to the origin box without metrics", () => {
    expect(focusOverlayGeometry(null, 800)).toEqual({ top: 0, left: 0, height: 800 });
    expect(focusOverlayGeometry(undefined)).toEqual({ top: 0, left: 0, height: 0 });
  });

  it("anchors to the visual viewport top, not the layout bottom", () => {
    // iOS keyboard open: layout 844px, visual 400px scrolled 120px down.
    expect(focusOverlayGeometry({ offsetTop: 120, height: 400 })).toEqual({
      top: 120,
      left: 0,
      height: 400,
    });
  });

  it("rounds sub-pixel metrics and clamps negatives", () => {
    expect(focusOverlayGeometry({ offsetTop: -3, height: 399.6, offsetLeft: 2.4 })).toEqual({
      top: 0,
      left: 2,
      height: 400,
    });
  });

  it("treats a zero/invalid height as missing metrics", () => {
    expect(focusOverlayGeometry({ offsetTop: 50, height: 0 }, 700).height).toBe(700);
    expect(focusOverlayGeometry({ offsetTop: 50, height: Number.NaN }, 700).top).toBe(0);
  });
});

describe("isKeyboardOccluding", () => {
  it("detects an open keyboard", () => {
    expect(isKeyboardOccluding({ offsetTop: 0, height: 400 }, 844)).toBe(true);
  });

  it("ignores small chrome differences", () => {
    expect(isKeyboardOccluding({ offsetTop: 0, height: 800 }, 844)).toBe(false);
  });

  it("is false without metrics", () => {
    expect(isKeyboardOccluding(null, 844)).toBe(false);
  });
});
