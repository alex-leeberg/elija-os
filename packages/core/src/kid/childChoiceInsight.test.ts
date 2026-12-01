import { describe, expect, it } from "vitest";

import { buildChildChoiceInsight, proposeEnergyDelta } from "./childChoiceInsight";

const stat = (chosen: number, veto: number) => ({
  activityConceptId: "a",
  chosenCount: chosen,
  vetoCount: veto,
});

describe("proposeEnergyDelta", () => {
  it("returns nothing without data", () => {
    expect(proposeEnergyDelta(-2, undefined)).toBeNull();
    expect(proposeEnergyDelta(-2, stat(1, 0))).toBeNull();
  });

  it("softens a draining activity the child freely picks", () => {
    const proposal = proposeEnergyDelta(-2, stat(4, 0));
    expect(proposal).toMatchObject({ from: -2, to: -1, values: { chosen: 4 } });
    expect(proposal!.reasonKey).toContain("reasonChosen");
  });

  it("does not soften when the child also vetoes it", () => {
    expect(proposeEnergyDelta(-2, stat(4, 1))).toBeNull();
  });

  it("hardens a neutral/charging activity the child keeps refusing", () => {
    expect(proposeEnergyDelta(0, stat(0, 3))).toMatchObject({ from: 0, to: -1 });
    expect(proposeEnergyDelta(2, stat(0, 5))).toMatchObject({ from: 2, to: 1 });
  });

  it("never proposes a change for an already-draining refused activity", () => {
    expect(proposeEnergyDelta(-1, stat(0, 5))).toBeNull();
  });

  it("stays inside the -3..3 ladder", () => {
    expect(proposeEnergyDelta(-3, stat(9, 0))).toMatchObject({ to: -2 });
  });
});

describe("buildChildChoiceInsight", () => {
  it("has no summary before any data exists", () => {
    const insight = buildChildChoiceInsight(0, undefined);
    expect(insight).toMatchObject({ chosenCount: 0, vetoCount: 0, summary: null, energyProposal: null });
  });

  it("summarises both counters", () => {
    const insight = buildChildChoiceInsight(-2, stat(7, 2));
    expect(insight.summary).toMatchObject({ values: { chosen: 7, vetoed: 2 } });
  });
});
