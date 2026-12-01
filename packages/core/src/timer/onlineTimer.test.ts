import { describe, expect, it } from "vitest";
import { clampMinutes, runDone, runFraction, spokenRemaining, startRun } from "./onlineTimer";

const T0 = Date.parse("2026-11-13T10:00:00Z");
describe("online hourglass", () => {
  it("clamps minutes to 1..120", () => { expect(clampMinutes(0)).toBe(1); expect(clampMinutes(500)).toBe(120); expect(clampMinutes(4.6)).toBe(5); });
  it("sand is half gone after half the time", () => { const r = startRun(10, T0); expect(runFraction(r, T0 + 5 * 60_000)).toBeCloseTo(0.5); });
  it("is done exactly at the end", () => { const r = startRun(2, T0); expect(runDone(r, T0 + 119_000)).toBe(false); expect(runDone(r, T0 + 120_000)).toBe(true); });
  it("speaks rounded-up minutes", () => {
    expect(spokenRemaining(3 * 60_000 + 1)).toEqual({ unit: "minutes", count: 4 });
    expect(spokenRemaining(30_000)).toEqual({ unit: "lessThanMinute", count: 0 });
  });
});
