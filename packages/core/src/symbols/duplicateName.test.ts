import { describe, expect, it } from "vitest";

import { duplicateLabelWarning, nextDuplicateLabel, splitNumberedLabel } from "./duplicateName";

describe("splitNumberedLabel", () => {
  it("splits a trailing number", () => {
    expect(splitNumberedLabel("Zähne putzen 3")).toEqual({ base: "Zähne putzen", n: 3 });
  });

  it("leaves a plain label alone", () => {
    expect(splitNumberedLabel("  Zähne   putzen ")).toEqual({ base: "Zähne putzen", n: null });
  });

  it("does not treat a lone number as a suffix", () => {
    expect(splitNumberedLabel("7")).toEqual({ base: "7", n: null });
  });
});

describe("nextDuplicateLabel", () => {
  it("starts at 2", () => {
    expect(nextDuplicateLabel("Baba & Dido besuchen", ["Baba & Dido besuchen"])).toBe(
      "Baba & Dido besuchen 2",
    );
  });

  it("counts instead of stacking suffixes", () => {
    expect(
      nextDuplicateLabel("Zähne putzen 2", ["Zähne putzen", "Zähne putzen 2"]),
    ).toBe("Zähne putzen 3");
  });

  it("fills the first free gap", () => {
    expect(nextDuplicateLabel("Malen", ["Malen", "Malen 3"])).toBe("Malen 2");
  });

  it("compares case- and whitespace-insensitively", () => {
    expect(nextDuplicateLabel("Malen", ["malen", "  MALEN 2 "])).toBe("Malen 3");
  });

  it("falls back for an empty label", () => {
    expect(nextDuplicateLabel("   ")).toBe("Aktivität 2");
  });
});

describe("duplicateLabelWarning", () => {
  it("stays quiet for a fresh name", () => {
    expect(duplicateLabelWarning("Zähne putzen", ["Anziehen"])).toBe(false);
  });

  it("warns regardless of case and padding", () => {
    expect(duplicateLabelWarning("  zähne   putzen ", ["Zähne putzen"])).toBe(true);
  });

  it("never warns on an empty name", () => {
    expect(duplicateLabelWarning("   ", ["Anziehen"])).toBe(false);
  });
});
