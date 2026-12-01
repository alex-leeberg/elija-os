import { describe, expect, it } from "vitest";

import { resolveTwoAxis, deriveAfterglowTwoAxis, batteryFromStep } from "./twoAxisModel";

describe("two-axis energy model", () => {
  it("birthday: loves it, empty afterwards → −− with afterglow often", () => {
    const r = resolveTwoAxis({ feel: "loves", battery: "empty" });
    expect(r.step).toBe("drain2");
    expect(r.afterglow).toBe("often");
    expect(r.insight).toBe("maskedDrain");
  });

  it("bath: meltdown start, charged afterwards → ++ without afterglow, transition hint", () => {
    const r = resolveTwoAxis({ feel: "meltdown", battery: "charged" });
    expect(r.step).toBe("charge2");
    expect(r.afterglow).toBe("none");
    expect(r.transitionHint).toBe(true);
  });

  it("homework: resistance, tired → − with afterglow may", () => {
    const r = resolveTwoAxis({ feel: "resists", battery: "tired" });
    expect(r.step).toBe("drain1");
    expect(r.afterglow).toBe("may");
  });

  it("trampoline: loves, charged → ++ pure regulation", () => {
    const r = resolveTwoAxis({ feel: "loves", battery: "charged" });
    expect(r.step).toBe("charge2");
    expect(r.afterglow).toBe("none");
    expect(r.insight).toBe("pureRegulation");
  });

  it("joy masking a tired battery is still afterglow often", () => {
    expect(deriveAfterglowTwoAxis("easy", "tired")).toBe("often");
  });

  it("manual override wins and is flagged", () => {
    const r = resolveTwoAxis({ feel: "loves", battery: "empty", afterglowOverride: "none" });
    expect(r.afterglow).toBe("none");
    expect(r.afterglowOverridden).toBe(true);
  });

  it("battery maps back from the stored step", () => {
    expect(batteryFromStep("drain2")).toBe("empty");
    expect(batteryFromStep(null)).toBe("same");
  });
});

import { TRANSITION_COST_EPOCH, transitionCostFor } from "./twoAxisModel";
import { buildEnergyAccount } from "./account";
import { bookedEnergyDelta } from "./ledger";
import { buildEnergyBudgetBlock } from "./budgetPrompt";

describe("hard-start transition cost", () => {
  it("resists costs 3, meltdown 6, every other start nothing", () => {
    expect(transitionCostFor("resists")).toBe(-3);
    expect(transitionCostFor("meltdown")).toBe(-6);
    expect(transitionCostFor("nudge")).toBe(0);
    expect(transitionCostFor("loves")).toBe(0);
    expect(transitionCostFor(null)).toBe(0);
  });

  it("days before the introduction keep their original numbers", () => {
    expect(transitionCostFor("meltdown", "2026-10-05")).toBe(0);
    expect(transitionCostFor("meltdown", TRANSITION_COST_EPOCH)).toBe(-6);
  });

  it("a vetoed activity books no transition cost", () => {
    expect(bookedEnergyDelta({ id: "a", energyDelta: -9, transitionCost: -6, vetoedAt: "x" })).toBe(0);
    expect(bookedEnergyDelta({ id: "a", energyDelta: -9, transitionCost: -6 })).toBe(-15);
  });

  it("the battery drops by the cost and the minus pane lists it as its own line", () => {
    const account = buildEnergyAccount({
      startCharge: 80,
      items: [{ id: "bath", label: "Baden", energyDelta: 18, transitionCost: -6, completedAt: "2026-10-06T07:00:00Z" }],
    });
    expect(account.current).toBe(92);
    expect(account.plus).toBe(18);
    expect(account.minus).toBe(6);
    expect(account.minusEntries.map((e) => [e.kind, e.delta])).toEqual([["transition", -6]]);
  });

  it("the Bear sees the hard-start cost", () => {
    const block = buildEnergyBudgetBlock({
      currentCharge: 70,
      existing: [{ label: "Baden", delta: 18, transitionCost: -6, startFeel: "meltdown" }],
    });
    expect(block).toContain("meltdown = -6");
    expect(block).toContain("hard start 💥 -6");
  });
});
