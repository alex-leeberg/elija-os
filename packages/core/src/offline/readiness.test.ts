import { describe, expect, it } from "vitest";
import { EMPTY_READINESS, dividerDash, readinessPercent } from "./readiness";

describe("readinessPercent", () => {
  it("is 100 only with plan, all pictures and all voice clips", () => {
    expect(readinessPercent({ plan: true, pictures: { done: 20, total: 20 }, voice: { done: 38, total: 38 } })).toBe(100);
  });
  it("never reaches 100 without a plan snapshot", () => {
    expect(readinessPercent({ plan: false, pictures: { done: 20, total: 20 }, voice: { done: 38, total: 38 } })).toBeLessThan(100);
  });
  it("stays below 100 while one clip is missing", () => {
    expect(readinessPercent({ plan: true, pictures: { done: 20, total: 20 }, voice: { done: 37, total: 38 } })).toBe(99);
  });
  it("counts half loaded parts proportionally", () => {
    expect(readinessPercent({ plan: true, pictures: { done: 5, total: 10 }, voice: { done: 5, total: 10 } })).toBe(65);
  });
});

describe("readinessPercent before counting", () => {
  it("is 0 on a fresh device", () => {
    expect(readinessPercent(EMPTY_READINESS)).toBe(0);
  });
  it("is 30 with only the plan while pictures and voice are not counted yet", () => {
    expect(readinessPercent({ ...EMPTY_READINESS, plan: true })).toBe(30);
  });
  it("counts a part with nothing to store as complete", () => {
    expect(readinessPercent({ plan: true, pictures: { done: 4, total: 4 }, voice: { done: 0, total: 0 } })).toBe(100);
  });
});

describe("dividerDash", () => {
  it("is a solid line at 100%", () => {
    expect(dividerDash(100).gap).toBe(0);
  });
  it("has wider gaps at the start than near the end", () => {
    expect(dividerDash(0).gap).toBeGreaterThan(dividerDash(90).gap);
    expect(dividerDash(99).gap).toBeGreaterThan(0);
  });
});
