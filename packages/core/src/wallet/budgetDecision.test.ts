import { describe, expect, it } from "vitest";
import { computePostSpend, evaluateBudgetPreflight } from "./budgetDecision";

const base = {
  enabled: true,
  pausedByBudget: false,
  isDeleted: false,
  monthlyBudgetCents: 200,
  spentCentsCurrentMonth: 0,
  walletFishBalance: 100,
  moduleSlug: "symbol_generation",
};

describe("evaluateBudgetPreflight", () => {
  it("passes under budget with wallet balance", () => {
    const out = evaluateBudgetPreflight(base);
    expect(out.ok).toBe(true);
    expect(out.estimatedFish).toBe(1);
  });

  it("rejects when module disabled", () => {
    const out = evaluateBudgetPreflight({ ...base, enabled: false });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.reason).toBe("module-disabled");
      expect(out.shouldAutoPause).toBe(false);
    }
  });

  it("rejects when paused by budget", () => {
    const out = evaluateBudgetPreflight({ ...base, pausedByBudget: true });
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.reason).toBe("module-disabled");
  });

  it("rejects when the fixed price exceeds the remaining budget", () => {
    const out = evaluateBudgetPreflight({ ...base, spentCentsCurrentMonth: 200 });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.reason).toBe("over-budget");
      expect(out.shouldAutoPause).toBe(true);
    }
  });

  it("treats monthlyBudgetCents=0 as unlimited", () => {
    const out = evaluateBudgetPreflight({
      ...base,
      monthlyBudgetCents: 0,
      spentCentsCurrentMonth: 9_999_999,
    });
    expect(out.ok).toBe(true);
  });

  it("rejects a premium action when the wallet is empty", () => {
    const out = evaluateBudgetPreflight({ ...base, walletFishBalance: 0 });
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.reason).toBe("empty-wallet");
  });

  it("lets free actions through on an empty wallet", () => {
    const out = evaluateBudgetPreflight({
      ...base,
      moduleSlug: "bear_chat",
      walletFishBalance: 0,
    });
    expect(out.ok).toBe(true);
    expect(out.estimatedFish).toBe(0);
  });
});

describe("computePostSpend", () => {
  it("charges the fixed fish price in 10-cent units", () => {
    const out = computePostSpend({
      spentCentsCurrentMonth: 190,
      monthlyBudgetCents: 200,
      chargeFish: 1,
    });
    expect(out.chargedFish).toBe(1);
    expect(out.chargeCents).toBe(10);
    expect(out.newSpentCents).toBe(200);
    expect(out.willPause).toBe(true);
  });

  it("never pauses when budget is 0 (unlimited)", () => {
    const out = computePostSpend({
      spentCentsCurrentMonth: 10_000,
      monthlyBudgetCents: 0,
      chargeFish: 5,
    });
    expect(out.willPause).toBe(false);
    expect(out.newSpentCents).toBe(10_050);
  });

  it("charges nothing for a free action", () => {
    const out = computePostSpend({
      spentCentsCurrentMonth: 0,
      monthlyBudgetCents: 200,
      chargeFish: 0,
    });
    expect(out.chargedFish).toBe(0);
    expect(out.chargeCents).toBe(0);
    expect(out.newSpentCents).toBe(0);
  });
});
