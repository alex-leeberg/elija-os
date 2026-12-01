import { describe, expect, it } from "vitest";

import {
  TIDE,
  demandFromLegacyDelta,
  effectiveDemand,
  learnAfterglowFactor,
  projectTide,
} from "./tide";

describe("projectTide — the birthday paradox", () => {
  it("a loved, demanding day drains today AND leaves a bill for tomorrow", () => {
    const birthday = projectTide({
      startCharge: 100,
      items: [
        { id: "guests", demand: "floods", durationMinutes: 60, startMinutes: 10 * 60 },
        { id: "presents", demand: "demandsHigh", durationMinutes: 30, startMinutes: 11 * 60 },
        { id: "cake", demand: "floods", durationMinutes: 30, startMinutes: 12 * 60 },
      ],
    });
    expect(birthday.endCharge).toBeLessThan(20);
    expect(birthday.morningPenalty).toBeGreaterThan(20);
    expect(birthday.overheatId).toBe("guests");
  });

  it("wild but demand-free play charges and melts the afterglow", () => {
    const withTrampoline = projectTide({
      startCharge: 60,
      startAfterglow: 20,
      items: [{ id: "trampoline", demand: "regulates", durationMinutes: 60 }],
    });
    expect(withTrampoline.endCharge).toBe(75);
    expect(withTrampoline.afterglow).toBeLessThan(20);
  });

  it("regulation is capped per hour", () => {
    const p = projectTide({ startCharge: 0, items: [{ id: "bike", demand: "regulates", durationMinutes: 90 }] });
    expect(p.endCharge).toBe(Math.round(TIDE.regulationCapPerHour * 1.5));
  });

  it("vetoed rows cost nothing", () => {
    const p = projectTide({ startCharge: 80, items: [{ id: "x", demand: "floods", vetoed: true }] });
    expect(p.endCharge).toBe(80);
    expect(p.afterglow).toBe(0);
  });

  it("predictability helps, spontaneous changes cost a little", () => {
    expect(projectTide({ startCharge: 50, items: [], onPlan: true }).endCharge).toBe(55);
    expect(projectTide({ startCharge: 50, items: [], spontaneousChanges: 20 }).endCharge).toBe(40);
  });
});

describe("novelty", () => {
  it("an unknown script is one level more demanding", () => {
    expect(effectiveDemand("demands", 0)).toBe("demandsHigh");
    expect(effectiveDemand("floods", 0)).toBe("floods");
    expect(effectiveDemand("regulates", 0)).toBe("regulates");
    expect(effectiveDemand("demands", 5)).toBe("demands");
  });
});

describe("learnAfterglowFactor", () => {
  it("moves towards reality by at most one step and stays in bounds", () => {
    expect(learnAfterglowFactor({ current: 0.3, predictedPenalty: 10, observedPenalty: 40 })).toBe(0.35);
    expect(learnAfterglowFactor({ current: 0.3, predictedPenalty: 30, observedPenalty: 26 })).toBe(0.28);
    expect(learnAfterglowFactor({ current: 0.7, predictedPenalty: 0, observedPenalty: 40 })).toBe(0.7);
  });
});

describe("demandFromLegacyDelta", () => {
  it("never turns joy into charging automatically", () => {
    expect(demandFromLegacyDelta(18)).toEqual({ demand: "carries", needsReview: true });
    expect(demandFromLegacyDelta(-30)).toEqual({ demand: "floods", needsReview: false });
    expect(demandFromLegacyDelta(-18).demand).toBe("demandsHigh");
    expect(demandFromLegacyDelta(-9).demand).toBe("demands");
    expect(demandFromLegacyDelta(0).demand).toBe("carries");
  });
});

import { tideDelta, isDemandLevel, observedMorningPenalty } from "./tide";

describe("tideDelta (ledger bridge)", () => {
  it("scales by duration and caps regulation", () => {
    expect(tideDelta({ demand: "demands", durationMinutes: 60 })).toBe(-18);
    expect(tideDelta({ demand: "regulates", durationMinutes: 60 })).toBe(15);
    expect(tideDelta({ demand: "floods", durationMinutes: 180 })).toBe(-40);
  });
  it("adds novelty", () => {
    expect(tideDelta({ demand: "demands", occurrences30d: 0 })).toBe(-18);
  });
  it("guards inputs", () => {
    expect(isDemandLevel("floods")).toBe(true);
    expect(isDemandLevel("loud")).toBe(false);
    expect(observedMorningPenalty(70)).toBe(30);
    expect(observedMorningPenalty(null)).toBeNull();
  });
});
