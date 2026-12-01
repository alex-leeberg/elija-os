import { describe, expect, it } from "vitest";
import { ADULT_MODE_HOLD_MS, ADULT_MODE_IDLE_MS, isAdultModeExpired, moveIdInDay } from "./adultMode";

describe("adult mode", () => {
  it("is entered by holding the bear for 2 seconds", () => {
    expect(ADULT_MODE_HOLD_MS).toBe(2000);
  });

  it("switches itself off after 3 minutes without touch", () => {
    expect(ADULT_MODE_IDLE_MS).toBe(180_000);
    expect(isAdultModeExpired(0, 179_999)).toBe(false);
    expect(isAdultModeExpired(0, 180_000)).toBe(true);
  });

  it("moves a queued card before another and keeps past rows in place", () => {
    const day = ["past1", "past2", "now", "a", "b", "c"];
    expect(moveIdInDay(day, "c", "a")).toEqual(["past1", "past2", "now", "c", "a", "b"]);
  });

  it("moves a card to the end of the queue window when there is no target", () => {
    const day = ["now", "a", "b", "c", "later"];
    expect(moveIdInDay(day, "a", null, "c")).toEqual(["now", "b", "c", "a", "later"]);
  });

  it("ignores unknown ids", () => {
    expect(moveIdInDay(["a", "b"], "x", "a")).toEqual(["a", "b"]);
  });
});
