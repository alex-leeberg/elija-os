import { describe, expect, it } from "vitest";
import { computePostSpend, evaluateBudgetPreflight } from "./budgetDecision";

const base = {
  enabled: true,
  pausedByBudget: false,
  isDeleted: false,
  monthlyBudgetCents: 100,
  spentCentsCurrentMonth: 0,
  estimatedCents: 5,
  walletFishBalance: 10_000,
  moduleSlug: "bear_chat",
};

describe("evaluateBudgetPreflight", () => {
  it("passes under budget with wallet balance", () => {
    const out = evaluateBudgetPreflight(base);
    expect(out.ok).toBe(true);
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

  it("rejects when spend+estimate exceeds budget and flags auto-pause", () => {
    const out = evaluateBudgetPreflight({
      ...base,
      spentCentsCurrentMonth: 99,
      estimatedCents: 5,
    });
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

  it("rejects when wallet fish balance is below estimate", () => {
    const out = evaluateBudgetPreflight({ ...base, walletFishBalance: 0 });
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.reason).toBe("empty-wallet");
  });
});

describe("computePostSpend", () => {
  it("adds charge and flips willPause at budget", () => {
    const out = computePostSpend({
      spentCentsCurrentMonth: 95,
      monthlyBudgetCents: 100,
      chargeCents: 5,
    });
    expect(out.newSpentCents).toBe(100);
    expect(out.willPause).toBe(true);
    expect(out.chargedFish).toBe(5);
  });

  it("never pauses when budget is 0 (unlimited)", () => {
    const out = computePostSpend({
      spentCentsCurrentMonth: 10_000,
      monthlyBudgetCents: 0,
      chargeCents: 5,
    });
    expect(out.willPause).toBe(false);
    expect(out.newSpentCents).toBe(10_005);
  });

  it("clamps negatives and rounds charges", () => {
    const out = computePostSpend({
      spentCentsCurrentMonth: -10,
      monthlyBudgetCents: 100,
      chargeCents: 2.6,
    });
    expect(out.newSpentCents).toBe(3);
    expect(out.chargeCents).toBe(3);
  });
});
