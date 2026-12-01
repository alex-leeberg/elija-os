import { describe, expect, it } from "vitest";
import { decideTranslation } from "./translationPolicy";

const base = { sourceLocale: "de", targetLocale: "en", familyLocales: ["de"], familyAiPaused: false };

describe("decideTranslation", () => {
  it("standard activity is paid by the system even when the family only speaks German", () => {
    expect(decideTranslation({ ...base, scope: "canon" }).payer).toBe("system");
  });
  it("family AI pause never blocks a standard activity", () => {
    expect(decideTranslation({ ...base, scope: "canon", familyAiPaused: true }).payer).toBe("system");
  });
  it("family activity is skipped when nobody in the family uses English", () => {
    expect(decideTranslation({ ...base, scope: "family" })).toEqual({ payer: "skip", reason: "language-not-used" });
  });
  it("family activity is translated by the family when English is in use", () => {
    expect(decideTranslation({ ...base, scope: "family", familyLocales: ["de", "en"] }).payer).toBe("family");
  });
  it("family AI pause stops family translations", () => {
    expect(decideTranslation({ ...base, scope: "family", familyLocales: ["en"], familyAiPaused: true })).toEqual({ payer: "skip", reason: "ai-paused" });
  });
  it("never translates into the source language", () => {
    expect(decideTranslation({ ...base, scope: "canon", targetLocale: "de" }).payer).toBe("skip");
  });
});
