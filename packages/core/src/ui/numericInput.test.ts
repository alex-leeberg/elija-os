import { describe, expect, it } from "vitest";

import {
  clampNumeric,
  parseNumericInput,
  parseTimeInput,
  stepNumeric,
} from "./numericInput";

describe("parseNumericInput", () => {
  it("returns null for an emptied field", () => {
    expect(parseNumericInput("")).toBeNull();
    expect(parseNumericInput("   ")).toBeNull();
  });

  it("returns undefined for garbage so callers can revert", () => {
    expect(parseNumericInput("abc")).toBeUndefined();
    expect(parseNumericInput("1..2")).toBeUndefined();
  });

  it("accepts comma decimals", () => {
    expect(parseNumericInput("14,6")).toBe(14.6);
  });

  it("clamps to min/max", () => {
    expect(parseNumericInput("999", { min: 0, max: 240 })).toBe(240);
    expect(parseNumericInput("-5", { min: 0, max: 240 })).toBe(0);
  });

  it("rounds when decimals are disallowed", () => {
    expect(parseNumericInput("12.6", { decimals: false })).toBe(13);
  });

  it("does not snap typed values to the step", () => {
    expect(parseNumericInput("13", { step: 5, min: 0, max: 60 })).toBe(13);
  });
});

describe("clampNumeric", () => {
  it("kills float dust", () => {
    expect(clampNumeric(0.1 + 0.2)).toBe(0.3);
  });
});

describe("stepNumeric", () => {
  it("steps up and down within bounds", () => {
    expect(stepNumeric(10, 1, { step: 5, max: 12 })).toBe(12);
    expect(stepNumeric(10, -1, { step: 5, min: 0 })).toBe(5);
  });

  it("starts from min when empty", () => {
    expect(stepNumeric(null, 1, { min: 5, step: 5 })).toBe(10);
  });
});

describe("parseTimeInput", () => {
  it("normalises valid times", () => {
    expect(parseTimeInput("9:05")).toBe("09:05");
  });
  it("rejects invalid times", () => {
    expect(parseTimeInput("24:00")).toBeUndefined();
    expect(parseTimeInput("9-05")).toBeUndefined();
  });
  it("returns null when cleared", () => {
    expect(parseTimeInput("")).toBeNull();
  });
});
