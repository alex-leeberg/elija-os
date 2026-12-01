import { describe, expect, it } from "vitest";

import { resolvePremiumAction, shouldInterceptClick } from "./premiumGate";

describe("resolvePremiumAction", () => {
  it("treats chat as free regardless of balance", () => {
    const state = resolvePremiumAction({ action: "bear_chat", fishBalance: 0 });
    expect(state).toEqual({ kind: "free", priceFish: 0 });
    expect(shouldInterceptClick(state)).toBe(false);
  });

  it("is ready when the wallet covers the fixed price", () => {
    const state = resolvePremiumAction({ action: "symbol_generation", fishBalance: 1 });
    expect(state).toEqual({ kind: "ready", priceFish: 1 });
    expect(shouldInterceptClick(state)).toBe(false);
  });

  it("hibernates on an empty wallet and reports the shortfall", () => {
    const state = resolvePremiumAction({ action: "symbol_generation", fishBalance: 0 });
    expect(state).toEqual({ kind: "hibernating", priceFish: 1, missingFish: 1 });
    expect(shouldInterceptClick(state)).toBe(true);
  });

  it("hibernates a 20 🐟 module when only partly funded", () => {
    const state = resolvePremiumAction({ action: "ai_module_month", fishBalance: 7 });
    expect(state).toEqual({ kind: "hibernating", priceFish: 20, missingFish: 13 });
  });

  it("never trusts a negative or fractional balance", () => {
    expect(resolvePremiumAction({ action: "ocr_extraction", fishBalance: -50 })).toEqual({
      kind: "hibernating",
      priceFish: 1,
      missingFish: 1,
    });
    expect(resolvePremiumAction({ action: "ocr_extraction", fishBalance: 0.9 })).toEqual({
      kind: "hibernating",
      priceFish: 1,
      missingFish: 1,
    });
    expect(resolvePremiumAction({ action: "ocr_extraction", fishBalance: Number.NaN }).kind).toBe(
      "hibernating",
    );
  });

  it("prices unknown actions at the 1 🐟 default", () => {
    expect(resolvePremiumAction({ action: "some_new_ai_thing", fishBalance: 5 })).toEqual({
      kind: "ready",
      priceFish: 1,
    });
  });
});
