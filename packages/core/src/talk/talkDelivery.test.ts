import { describe, expect, it } from "vitest";

import {
  TALK_PUSH_HOURLY_BUDGET,
  decideTalkDelivery,
  isWithinQuietHours,
  parseClockMinute,
} from "./talkDelivery";

const base = {
  urgency: "normal" as const,
  minuteOfDay: 12 * 60,
  quietStartMinute: 22 * 60,
  quietEndMinute: 7 * 60,
  pushesLastHour: 0,
};

describe("quiet window", () => {
  it("wraps past midnight", () => {
    expect(isWithinQuietHours(23 * 60, 22 * 60, 7 * 60)).toBe(true);
    expect(isWithinQuietHours(3 * 60, 22 * 60, 7 * 60)).toBe(true);
    expect(isWithinQuietHours(12 * 60, 22 * 60, 7 * 60)).toBe(false);
  });

  it("treats a missing or empty window as always awake", () => {
    expect(isWithinQuietHours(3 * 60, null, 7 * 60)).toBe(false);
    expect(isWithinQuietHours(3 * 60, 7 * 60, 7 * 60)).toBe(false);
  });

  it("reads clock strings", () => {
    expect(parseClockMinute("22:00")).toBe(1320);
    expect(parseClockMinute("07:30:00")).toBe(450);
    expect(parseClockMinute("nonsense")).toBeNull();
    expect(parseClockMinute(null)).toBeNull();
    expect(parseClockMinute("29:00")).toBeNull();
  });
});

describe("decideTalkDelivery", () => {
  it("always rings for an urgent sentence, night or flood", () => {
    expect(
      decideTalkDelivery({
        ...base,
        urgency: "urgent",
        minuteOfDay: 3 * 60,
        pushesLastHour: 99,
      }),
    ).toMatchObject({ push: true, reason: "urgent" });
  });

  it("stays silent at night but still records", () => {
    const decision = decideTalkDelivery({ ...base, minuteOfDay: 2 * 60 });
    expect(decision).toMatchObject({ record: true, push: false, reason: "quiet-hours" });
  });

  it("rings during the day", () => {
    expect(decideTalkDelivery(base)).toMatchObject({ push: true, reason: "ok" });
  });

  it("stops the barrage once the hourly budget is used up", () => {
    expect(
      decideTalkDelivery({ ...base, pushesLastHour: TALK_PUSH_HOURLY_BUDGET }),
    ).toMatchObject({ push: false, reason: "rate-limited" });
    expect(
      decideTalkDelivery({ ...base, pushesLastHour: TALK_PUSH_HOURLY_BUDGET - 1 }),
    ).toMatchObject({ push: true });
  });

  it("respects an explicit budget", () => {
    expect(
      decideTalkDelivery({ ...base, pushesLastHour: 2, hourlyBudget: 2 }),
    ).toMatchObject({ push: false, reason: "rate-limited" });
  });
});
