import { describe, expect, it } from "vitest";
import {
  deriveMoodRating,
  ratingToSleepScale,
  sleepScaleToRating,
} from "./sleepToEnergy";

describe("sleepScaleToRating", () => {
  it("folds the six tiles onto the logbook scale", () => {
    expect(sleepScaleToRating(1)).toBe(1);
    expect(sleepScaleToRating(3)).toBe(3);
    expect(sleepScaleToRating(6)).toBe(5);
  });

  it("ignores anything off-scale", () => {
    expect(sleepScaleToRating(0)).toBeNull();
    expect(sleepScaleToRating(7)).toBeNull();
    expect(sleepScaleToRating(null)).toBeNull();
    expect(sleepScaleToRating(undefined)).toBeNull();
    expect(sleepScaleToRating(Number.NaN)).toBeNull();
  });

  it("maps back onto a tile for the pre-filled question", () => {
    expect(ratingToSleepScale(1)).toBe(1);
    expect(ratingToSleepScale(5)).toBe(6);
    expect(ratingToSleepScale(null)).toBeNull();
    expect(ratingToSleepScale(9)).toBeNull();
  });
});

describe("deriveMoodRating", () => {
  it("says nothing about an untouched day", () => {
    expect(deriveMoodRating({ plannedCount: 0, completedCount: 0, vetoCount: 0 })).toBeNull();
    expect(deriveMoodRating({ plannedCount: 5, completedCount: 0, vetoCount: 0 })).toBeNull();
  });

  it("reads a smooth day as a good day", () => {
    expect(deriveMoodRating({ plannedCount: 5, completedCount: 5, vetoCount: 0 })).toBe(5);
    expect(deriveMoodRating({ plannedCount: 5, completedCount: 2, vetoCount: 0 })).toBe(4);
  });

  it("reads refusals as a harder day", () => {
    expect(deriveMoodRating({ plannedCount: 6, completedCount: 3, vetoCount: 1 })).toBe(3);
    expect(deriveMoodRating({ plannedCount: 6, completedCount: 2, vetoCount: 3 })).toBe(2);
  });

  it("counts a meltdown one step down and never leaves 1..5", () => {
    expect(deriveMoodRating({ plannedCount: 5, completedCount: 5, vetoCount: 0, hadMeltdown: true })).toBe(4);
    expect(
      deriveMoodRating({ plannedCount: 4, completedCount: 0, vetoCount: 4, hadMeltdown: true }),
    ).toBe(1);
  });
});
