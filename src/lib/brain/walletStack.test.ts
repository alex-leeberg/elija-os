import { describe, expect, it } from "vitest";

import {
  WALLET_STACK_CONTRACT,
  walletDragTravel,
  walletGripRotation,
  walletStackTones,
  walletToneClass,
  registerStateAfterDrag,
  registerVisibleCount,
} from "./walletStack";

describe("wallet tones", () => {
  it("shows the previous register through each lower card's corners", () => {
    const { underlays, tail } = walletStackTones(["future", "live", "ink"]);
    expect(underlays).toEqual(["canvas", "future", "live"]);
    expect(tail).toBe("ink");
  });

  it("shows the following register through each upper card's corners", () => {
    const { underlays } = walletStackTones(["research", "agent"], "upper");
    expect(underlays).toEqual(["agent", "canvas"]);
  });

  it("falls back to the canvas for an empty stack", () => {
    expect(walletStackTones([])).toEqual({ underlays: [], tail: "canvas" });
    expect(walletToneClass("agent")).toBe("wallet-tone-agent");
  });
});

describe("grip chevron", () => {
  it("points down when closed and up when open for every register", () => {
    expect(walletGripRotation("upper", false)).toBe(0);
    expect(walletGripRotation("upper", true)).toBe(180);
    expect(walletGripRotation("lower", false)).toBe(0);
    expect(walletGripRotation("lower", true)).toBe(180);
  });
});


describe("wallet stack contract", () => {
  it("keeps the upper and lower visible edges distinct", () => {
    expect(WALLET_STACK_CONTRACT.upper.visibleEdge).toBe("bottom");
    expect(WALLET_STACK_CONTRACT.lower.visibleEdge).toBe("top");
  });
});

describe("register expansion", () => {
  it("uses the visible edge direction and never produces a navigation state", () => {
    expect(registerStateAfterDrag(40, 0, "upper", "collapsed")).toBe("expanded");
    expect(registerStateAfterDrag(-40, 0, "lower", "collapsed")).toBe("expanded");
    expect(registerStateAfterDrag(-30, 0, "upper", "expanded")).toBe("collapsed");
  });

  it("keeps the state for an inconclusive drag", () => {
    expect(registerStateAfterDrag(6, 10, "upper", "collapsed")).toBe("collapsed");
    expect(registerStateAfterDrag(-6, -10, "lower", "expanded")).toBe("expanded");
  });

  it("opens on a flick even without the full distance", () => {
    expect(registerStateAfterDrag(8, 900, "upper", "collapsed")).toBe("expanded");
    expect(registerStateAfterDrag(-8, -900, "lower", "collapsed")).toBe("expanded");
  });

  it("shows a stable collapsed subset", () => {
    expect(registerVisibleCount(7, false, 2)).toBe(2);
    expect(registerVisibleCount(7, true, 2)).toBe(7);
  });
});

describe("drag travel", () => {
  it("follows the finger in the opening direction of a lower register", () => {
    expect(walletDragTravel(-40, "lower")).toBe(-40);
    expect(walletDragTravel(-400, "lower")).toBe(-120);
    expect(walletDragTravel(100, "lower")).toBe(30);
  });

  it("follows the finger downward for an upper register", () => {
    expect(walletDragTravel(40, "upper")).toBe(40);
    expect(walletDragTravel(400, "upper")).toBe(120);
    expect(walletDragTravel(-100, "upper")).toBe(-30);
  });
});
