import { describe, expect, it } from "vitest";
import { guardProgress, readStreakState, registerCompletion } from "./streakGuard";

describe("streak guard", () => {
  it("rejects malformed stored incidents", () => {
    expect(readStreakState({ day: "2026-11-19", incident: { id: "x", items: [{ id: "a" }] } }).incident).toBeUndefined();
    expect(readStreakState(null)).toEqual({});
  });
  it("locks 60s when the 3rd tick lands under 40s", () => {
    let s = registerCompletion([], 0);
    s = registerCompletion(s.recent, 10_000);
    s = registerCompletion(s.recent, 39_000);
    expect(s.guardUntil).toBe(99_000);
  });
  it("does not lock when the 3rd tick is at 40s or later", () => {
    let s = registerCompletion([], 0);
    s = registerCompletion(s.recent, 10_000);
    s = registerCompletion(s.recent, 40_000);
    expect(s.guardUntil).toBeNull();
  });
  it("two quick ticks never lock", () => {
    const s = registerCompletion(registerCompletion([], 0).recent, 1_000);
    expect(s.guardUntil).toBeNull();
  });
  it("progress runs from 0 to 1", () => {
    expect(guardProgress(60_000, 0)).toBe(0);
    expect(guardProgress(60_000, 60_000)).toBe(1);
  });
});
