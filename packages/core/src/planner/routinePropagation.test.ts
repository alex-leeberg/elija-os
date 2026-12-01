import { describe, expect, it } from "vitest";

import { classifyRoutineInstance, planRoutineChildReplace } from "./routinePropagation";

describe("classifyRoutineInstance", () => {
  it("separates template, future, today and past", () => {
    expect(classifyRoutineInstance({ kind: "template" }, "2026-09-30")).toBe("template");
    expect(classifyRoutineInstance({ kind: "day", planDate: "2026-10-01" }, "2026-09-30")).toBe("future");
    expect(classifyRoutineInstance({ kind: "day", planDate: "2026-09-30" }, "2026-09-30")).toBe("today");
    expect(classifyRoutineInstance({ kind: "day", planDate: "2026-09-29" }, "2026-09-30")).toBe("past");
  });
});

describe("planRoutineChildReplace", () => {
  const steps = [
    { id: "a", completed: true, started: true },
    { id: "b", completed: false, started: true },
    { id: "c", completed: false, started: false },
  ];
  it("never touches the past", () => {
    expect(planRoutineChildReplace("past", steps, 5)).toBeNull();
  });
  it("replaces everything in future days and templates", () => {
    expect(planRoutineChildReplace("future", steps, 4)).toEqual({ retireIds: ["a", "b", "c"], appendFromIndex: 0 });
    expect(planRoutineChildReplace("template", steps, 4)?.appendFromIndex).toBe(0);
  });
  it("keeps started steps today and appends the remaining master steps", () => {
    expect(planRoutineChildReplace("today", steps, 5)).toEqual({ retireIds: ["c"], appendFromIndex: 2 });
    expect(planRoutineChildReplace("today", steps, 1)?.appendFromIndex).toBe(1);
  });
  it("protects the step running right now", () => {
    const running = [
      { id: "a", completed: true, started: true },
      { id: "b", completed: false, started: false },
      { id: "c", completed: false, started: false },
    ];
    expect(planRoutineChildReplace("today", running, 4)).toEqual({ retireIds: ["c"], appendFromIndex: 2 });
    const fresh = running.map((s) => ({ ...s, completed: false, started: false }));
    expect(planRoutineChildReplace("today", fresh, 4)).toEqual({ retireIds: ["a", "b", "c"], appendFromIndex: 0 });
    expect(planRoutineChildReplace("today", fresh, 4, true)).toEqual({ retireIds: ["b", "c"], appendFromIndex: 1 });
  });
  it("never rebuilds a routine that is already done or vetoed today", () => {
    const doneSteps = [{ id: "a", completed: true, started: true }];
    expect(planRoutineChildReplace("today", doneSteps, 5, true, true)).toBeNull();
    // Templates and future days still receive the change.
    expect(planRoutineChildReplace("template", doneSteps, 5, false, true)?.appendFromIndex).toBe(0);
    expect(planRoutineChildReplace("future", doneSteps, 5, false, true)?.retireIds).toEqual(["a"]);
  });
});
