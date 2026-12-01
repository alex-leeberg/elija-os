import { describe, expect, it } from "vitest";

import {
  DEFAULT_KID_EXIT_HOLD,
  deviceClassForWidth,
  effectiveHoldMs,
  holdSecondsOptions,
  parseHoldSeconds,
  serializeHoldSeconds,
} from "./kioskExitLock";

describe("parseHoldSeconds", () => {
  it("falls back on garbage", () => {
    expect(parseHoldSeconds(null, 4)).toBe(4);
    expect(parseHoldSeconds("3", 4)).toBe(4);
    expect(parseHoldSeconds(undefined)).toBe(0);
  });

  it("clamps to 0..8", () => {
    expect(parseHoldSeconds(-2)).toBe(0);
    expect(parseHoldSeconds(99)).toBe(8);
    expect(parseHoldSeconds(3.4)).toBe(3);
  });
});

describe("serializeHoldSeconds", () => {
  it("round-trips", () => {
    expect(serializeHoldSeconds(5)).toBe(5);
    expect(parseHoldSeconds(serializeHoldSeconds(12))).toBe(8);
  });
});

describe("holdSecondsOptions", () => {
  it("offers tap plus 1..8", () => {
    const options = holdSecondsOptions();
    expect(options).toHaveLength(9);
    expect(options[0]).toBe(0);
    expect(options.at(-1)).toBe(8);
  });
});

describe("deviceClassForWidth", () => {
  it("splits at the tablet breakpoint", () => {
    expect(deviceClassForWidth(390)).toBe("phone");
    expect(deviceClassForWidth(767)).toBe("phone");
    expect(deviceClassForWidth(768)).toBe("tablet");
    expect(deviceClassForWidth(1180)).toBe("tablet");
  });

  it("treats unknown width as tablet (safer lock)", () => {
    expect(deviceClassForWidth(0)).toBe("tablet");
    expect(deviceClassForWidth(Number.NaN)).toBe("tablet");
  });
});

describe("effectiveHoldMs", () => {
  it("uses defaults when settings are missing", () => {
    expect(effectiveHoldMs(null, "phone")).toBe(0);
    expect(effectiveHoldMs(undefined, "tablet")).toBe(4000);
    expect(DEFAULT_KID_EXIT_HOLD.tablet).toBe(4);
  });

  it("converts configured seconds to ms", () => {
    expect(effectiveHoldMs({ phone: 2, tablet: 8 }, "phone")).toBe(2000);
    expect(effectiveHoldMs({ phone: 2, tablet: 8 }, "tablet")).toBe(8000);
  });
});
