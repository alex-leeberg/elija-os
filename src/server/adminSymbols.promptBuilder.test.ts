import { describe, expect, it } from "vitest";

import { buildSymbolPrompt, isStorageMissingError, pickEffectiveActivityPrompt } from "./adminSymbols.server";

describe("pickEffectiveActivityPrompt", () => {
  it("prefers a non-empty override over the persisted concept prompt", () => {
    expect(pickEffectiveActivityPrompt("Peppa-style bath time", "generic bath")).toBe("Peppa-style bath time");
  });

  it("falls back to the persisted concept prompt when override is empty/whitespace", () => {
    expect(pickEffectiveActivityPrompt("   ", "generic bath")).toBe("generic bath");
    expect(pickEffectiveActivityPrompt(null, "generic bath")).toBe("generic bath");
    expect(pickEffectiveActivityPrompt(undefined, "generic bath")).toBe("generic bath");
  });

  it("returns null when neither override nor concept prompt is present", () => {
    expect(pickEffectiveActivityPrompt(null, null)).toBeNull();
    expect(pickEffectiveActivityPrompt("", "")).toBeNull();
  });
});

describe("buildSymbolPrompt", () => {
  it("composes design + activity prompt with hard constraints and trims to 3500 chars", () => {
    const out = buildSymbolPrompt("Peppa Pig style", "Brushing teeth");
    expect(out).toContain("Peppa Pig style");
    expect(out).toContain("Activity concept: Brushing teeth");
    expect(out).toContain("Hard constraints:");
    expect(out.length).toBeLessThanOrEqual(3500);
  });

  it("caps overly long prompts at 3500 chars", () => {
    const big = "x".repeat(5000);
    expect(buildSymbolPrompt(big, "y").length).toBe(3500);
  });
});

describe("isStorageMissingError", () => {
  it("returns false when the storage list found the object", () => {
    expect(isStorageMissingError({ found: true })).toBe(false);
  });

  it("returns true when the storage list returned no matching entry", () => {
    expect(isStorageMissingError({ found: false })).toBe(true);
  });
});
