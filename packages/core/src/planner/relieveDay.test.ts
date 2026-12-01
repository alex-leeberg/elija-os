import { describe, expect, it } from "vitest";

import { planDayRelief, type RelieveItem } from "./relieveDay";

const at = (start: string, minutes = 30): Partial<RelieveItem> => ({
  startTime: start,
  estimatedDurationMinutes: minutes,
});

describe("planDayRelief", () => {
  it("does nothing when the forecast already stays above the target", () => {
    const plan = planDayRelief({
      startCharge: 90,
      items: [{ id: "a", energyDelta: -9, ...at("15:00") }],
      nowMinutes: 14 * 60,
    });
    expect(plan.removeIds).toEqual([]);
    expect(plan.reachedTarget).toBe(true);
    expect(plan.recoveryCount).toBe(0);
  });

  it("drops the heaviest remaining drain first and stops as soon as the target is met", () => {
    const plan = planDayRelief({
      startCharge: 60,
      items: [
        { id: "light", energyDelta: -6, ...at("15:00") },
        { id: "heavy", energyDelta: -30, ...at("16:00") },
        { id: "medium", energyDelta: -12, ...at("17:00") },
      ],
      nowMinutes: 14 * 60,
      target: 42,
    });
    expect(plan.forecastBefore).toBe(12);
    // One removal is enough (12 + 30 = 42) — the medium drain survives.
    expect(plan.removeIds).toEqual(["heavy"]);
    expect(plan.forecastAfter).toBe(42);
    expect(plan.reachedTarget).toBe(true);
  });

  it("never touches the past, fixed clock times, locked, completed or vetoed rows", () => {
    const plan = planDayRelief({
      startCharge: 50,
      items: [
        { id: "past", energyDelta: -20, ...at("08:00") },
        { id: "done", energyDelta: -20, completedAt: "2026-09-03T15:00:00Z", ...at("15:00") },
        { id: "vetoed", energyDelta: -20, vetoedAt: "2026-09-03T15:00:00Z", ...at("15:30") },
        { id: "school", energyDelta: -20, startTimeIsFixed: true, ...at("16:00") },
        { id: "pinned", energyDelta: -20, isLocked: true, ...at("16:30") },
        { id: "free", energyDelta: -20, ...at("17:00") },
      ],
      nowMinutes: 14 * 60,
      target: 42,
    });
    expect(plan.removeIds).toEqual(["free"]);
    expect(plan.reachedTarget).toBe(false);
  });

  it("never drops a routine container, only its children", () => {
    const plan = planDayRelief({
      startCharge: 50,
      items: [
        { id: "routine", isRoutine: true, energyDelta: -40, ...at("16:00") },
        { id: "child", parentId: "routine", energyDelta: -30, ...at("16:00") },
      ],
      nowMinutes: 14 * 60,
      target: 42,
    });
    expect(plan.removeIds).toEqual(["child"]);
    expect(plan.removeIds).not.toContain("routine");
  });

  it("asks for recovery rows only when the removals cannot close the gap", () => {
    const plan = planDayRelief({
      startCharge: 30,
      items: [{ id: "school", energyDelta: -20, startTimeIsFixed: true, ...at("16:00") }],
      nowMinutes: 14 * 60,
      target: 42,
      recoveryDelta: 9,
    });
    expect(plan.removeIds).toEqual([]);
    expect(plan.forecastAfter).toBe(10);
    expect(plan.recoveryCount).toBe(3);
  });
});
