import { describe, expect, it } from "vitest";
import { batchPresetsFor, batchTotalFish, clampBatchSize, batchProgress } from "./batchPlan";

describe("batch picture plan", () => {
  it("offers 10/20/50 below the missing count plus all", () => {
    expect(batchPresetsFor(61)).toEqual([10, 20, 50, 61]);
    expect(batchPresetsFor(15)).toEqual([10, 15]);
    expect(batchPresetsFor(0)).toEqual([]);
  });
  it("costs 3 fish per picture with Gemini Flash Lite", () => {
    expect(batchTotalFish(20, "gemini-3.1-flash-lite-image")).toBe(60);
  });
  it("costs 12 fish per picture with Gemini Pro", () => {
    expect(batchTotalFish(10, "gemini-3-pro-image")).toBe(120);
  });
  it("unknown model costs the cheapest 1 fish per picture", () => {
    expect(batchTotalFish(61, "nope")).toBe(61);
  });
  it("never batches more than what is missing", () => {
    expect(clampBatchSize(50, 12)).toBe(12);
  });
  it("counts failed pictures as handled", () => {
    expect(batchProgress({ total: 10, done: 4, failed: 1 })).toEqual({ handled: 5, remaining: 5, percent: 50 });
  });
});
