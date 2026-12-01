import { describe, expect, it } from "vitest";

import {
  advanceStep,
  handsOffAdvance,
  handsOffIsArmed,
  resolveStepSeconds,
  cleanMicroStepSeconds,
  cleanMicroStepsMode,
  isTopLevelConcept,
  matchesMicroStepFilter,
  microStepCountsByParent,

  nextStepPosition,
  orderedMicroSteps,
  renumberSteps,
  stepProgressLabel,
  stepVisibility,
} from "./microSteps";

const step = (id: string, parentConceptId: string | null, stepPosition: number | null, label = id) => ({
  id,
  parentConceptId,
  stepPosition,
  label,
});

describe("cleanMicroStepsMode", () => {
  it("keeps the three known modes and falls back to off", () => {
    expect(cleanMicroStepsMode("always")).toBe("always");
    expect(cleanMicroStepsMode("on_request")).toBe("on_request");
    expect(cleanMicroStepsMode("nonsense")).toBe("off");
    expect(cleanMicroStepsMode(undefined)).toBe("off");
  });
});

describe("cleanMicroStepSeconds", () => {
  it("clamps to a calm range and treats 0 as no timer", () => {
    expect(cleanMicroStepSeconds(180)).toBe(180);
    expect(cleanMicroStepSeconds(0)).toBeNull();
    expect(cleanMicroStepSeconds(-5)).toBeNull();
    expect(cleanMicroStepSeconds(2)).toBe(5);
    expect(cleanMicroStepSeconds(99999)).toBe(1800);
    expect(cleanMicroStepSeconds("180")).toBeNull();
  });
});

describe("orderedMicroSteps", () => {
  it("orders by position, keeps other parents out, and never randomises gaps", () => {
    const all = [
      step("b", "p", 2),
      step("a", "p", 1),
      step("z", "p", null, "zahnpasta"),
      step("other", "q", 1),
      step("m", "p", null, "mund"),
    ];
    expect(orderedMicroSteps(all, "p").map((s) => s.id)).toEqual(["a", "b", "m", "z"]);
  });

  it("returns nothing for an activity without steps", () => {
    expect(orderedMicroSteps([step("a", null, null)], "p")).toEqual([]);
  });
});

describe("nextStepPosition / renumberSteps", () => {
  it("appends behind the highest position", () => {
    expect(nextStepPosition([])).toBe(1);
    expect(nextStepPosition([step("a", "p", 1), step("b", "p", 4)])).toBe(5);
  });

  it("closes holes after a delete or a drag", () => {
    const renumbered = renumberSteps([step("a", "p", 3), step("b", "p", 7)]);
    expect(renumbered.map((s) => s.stepPosition)).toEqual([1, 2]);
  });

  it("closes the hole a removed middle step leaves behind", () => {
    const remaining = [step("a", "p", 1), step("b", "p", 2), step("c", "p", 3), step("d", "p", 4)]
      // step "b" was deleted
      .filter((s) => s.id !== "b");
    const renumbered = renumberSteps(orderedMicroSteps(remaining, "p"));
    expect(renumbered.map((s) => [s.id, s.stepPosition])).toEqual([
      ["a", 1],
      ["c", 2],
      ["d", 3],
    ]);
  });
});


describe("isTopLevelConcept", () => {
  it("treats only parentless rows as activities", () => {
    expect(isTopLevelConcept({ parentConceptId: null })).toBe(true);
    expect(isTopLevelConcept({ parentConceptId: "p" })).toBe(false);
  });
});

describe("stepVisibility", () => {
  it("needs steps AND a mode", () => {
    expect(stepVisibility({ mode: "always", stepCount: 0 })).toBe("none");
    expect(stepVisibility({ mode: "off", stepCount: 3 })).toBe("none");
    expect(stepVisibility({ mode: "on_request", stepCount: 3 })).toBe("on_request");
    expect(stepVisibility({ mode: "always", stepCount: 3 })).toBe("auto");
  });
});

describe("stepProgressLabel", () => {
  it("is 1-based and clamped", () => {
    expect(stepProgressLabel(0, 4)).toEqual({ current: 1, total: 4 });
    expect(stepProgressLabel(9, 4)).toEqual({ current: 4, total: 4 });
    expect(stepProgressLabel(0, 0)).toEqual({ current: 0, total: 0 });
  });
});

describe("advanceStep", () => {
  it("walks forward and finishes the activity on the last step", () => {
    expect(advanceStep({ index: 0, total: 3 })).toEqual({ nextIndex: 1, done: false });
    expect(advanceStep({ index: 2, total: 3 })).toEqual({ nextIndex: 2, done: true });
    expect(advanceStep({ index: 0, total: 0 })).toEqual({ nextIndex: 0, done: true });
  });
});

describe("microStepCountsByParent / matchesMicroStepFilter", () => {
  it("counts steps per parent and ignores top-level rows", () => {
    const counts = microStepCountsByParent([
      { parentConceptId: null },
      { parentConceptId: "a" },
      { parentConceptId: "a" },
      { parentConceptId: "b" },
    ]);
    expect(counts.get("a")).toBe(2);
    expect(counts.get("b")).toBe(1);
    expect(counts.size).toBe(2);
  });

  it("filters activities by whether they have steps", () => {
    expect(matchesMicroStepFilter(0, "all")).toBe(true);
    expect(matchesMicroStepFilter(3, "all")).toBe(true);
    expect(matchesMicroStepFilter(3, "with")).toBe(true);
    expect(matchesMicroStepFilter(0, "with")).toBe(false);
    expect(matchesMicroStepFilter(0, "without")).toBe(true);
    expect(matchesMicroStepFilter(2, "without")).toBe(false);
  });
});

describe("resolveStepSeconds", () => {
  it("prefers the step's own timer", () => {
    expect(resolveStepSeconds({ parentSeconds: 60, stepSeconds: 20 })).toEqual({
      seconds: 20,
      source: "step",
    });
  });

  it("falls back to the parent's general timer", () => {
    expect(resolveStepSeconds({ parentSeconds: 60, stepSeconds: null })).toEqual({
      seconds: 60,
      source: "parent",
    });
  });

  it("reports none when neither side has a timer", () => {
    expect(resolveStepSeconds({ parentSeconds: null, stepSeconds: undefined })).toEqual({
      seconds: null,
      source: "none",
    });
  });

  it("clamps like the shared cleaner (5s..30min)", () => {
    expect(resolveStepSeconds({ parentSeconds: null, stepSeconds: 2 }).seconds).toBe(5);
    expect(resolveStepSeconds({ parentSeconds: null, stepSeconds: 9999 }).seconds).toBe(1800);
    expect(resolveStepSeconds({ parentSeconds: 45, stepSeconds: 0 })).toEqual({
      seconds: 45,
      source: "parent",
    });
  });
});

describe("handsOffAdvance", () => {
  it("never advances when hands-off is off", () => {
    expect(handsOffAdvance({ handsOff: false, seconds: 10, elapsed: 99 })).toBe(false);
  });

  it("never advances without a timer", () => {
    expect(handsOffAdvance({ handsOff: true, seconds: null, elapsed: 99 })).toBe(false);
    expect(handsOffAdvance({ handsOff: true, seconds: 0, elapsed: 99 })).toBe(false);
  });

  it("advances once the bar is full", () => {
    expect(handsOffAdvance({ handsOff: true, seconds: 10, elapsed: 9 })).toBe(false);
    expect(handsOffAdvance({ handsOff: true, seconds: 10, elapsed: 10 })).toBe(true);
  });
});

describe("handsOffIsArmed", () => {
  it("is armed by a general timer alone", () => {
    expect(
      handsOffIsArmed({ handsOff: true, parentSeconds: 30, stepSecondsList: [null, null] }),
    ).toBe(true);
  });

  it("is armed when every step carries its own timer", () => {
    expect(
      handsOffIsArmed({ handsOff: true, parentSeconds: null, stepSecondsList: [10, 20] }),
    ).toBe(true);
  });

  it("is not armed when a step would have no timer at all", () => {
    expect(
      handsOffIsArmed({ handsOff: true, parentSeconds: null, stepSecondsList: [10, null] }),
    ).toBe(false);
    expect(
      handsOffIsArmed({ handsOff: true, parentSeconds: null, stepSecondsList: [] }),
    ).toBe(false);
  });

  it("is not armed when hands-off is off", () => {
    expect(
      handsOffIsArmed({ handsOff: false, parentSeconds: 30, stepSecondsList: [10] }),
    ).toBe(false);
  });
});
