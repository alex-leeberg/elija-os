import { describe, expect, it } from "vitest";

import { elijaDayKey } from "../time/berlinNow";
import {
  addDaysToDayKey,
  canSkipDay,
  elijaDayStartInstant,
  msUntilNextRollover,
  resolveLiveDayKey,
  splitDuration,
} from "./dayRollover";

describe("elijaDayStartInstant", () => {
  it("starts a summer day at 03:00 Berlin (01:00Z)", () => {
    expect(elijaDayStartInstant("2026-09-13").toISOString()).toBe("2026-09-13T01:00:00.000Z");
  });

  it("starts a winter day at 03:00 Berlin (02:00Z)", () => {
    expect(elijaDayStartInstant("2026-12-05").toISOString()).toBe("2026-12-05T02:00:00.000Z");
  });

  it("is the FIRST minute of that day key", () => {
    for (const key of ["2026-09-13", "2026-12-05", "2026-03-29", "2026-10-25"]) {
      const start = elijaDayStartInstant(key);
      expect(elijaDayKey(start)).toBe(key);
      expect(elijaDayKey(new Date(start.getTime() - 60_000))).not.toBe(key);
    }
  });
});

describe("addDaysToDayKey", () => {
  it("adds and subtracts across month and year boundaries", () => {
    expect(addDaysToDayKey("2026-09-06", 1)).toBe("2026-09-07");
    expect(addDaysToDayKey("2026-08-31", 1)).toBe("2026-09-01");
    expect(addDaysToDayKey("2027-01-01", -1)).toBe("2026-12-31");
  });
});

describe("msUntilNextRollover", () => {
  it("counts down to 03:00 Berlin from the afternoon", () => {
    // 2026-09-06 12:00Z = 14:00 CEST → 13h to 03:00 next day
    const ms = msUntilNextRollover(new Date("2026-09-06T12:00:00Z"));
    expect(splitDuration(ms)).toEqual({ hours: 13, minutes: 0 });
  });

  it("counts a small remainder just before the flip", () => {
    // 00:30Z = 02:30 CEST → 30 minutes left
    const ms = msUntilNextRollover(new Date("2026-09-07T00:30:00Z"));
    expect(splitDuration(ms)).toEqual({ hours: 0, minutes: 30 });
  });

  it("is nearly a full day right after the flip", () => {
    // 01:05Z = 03:05 CEST → ~23h55m
    const ms = msUntilNextRollover(new Date("2026-09-07T01:05:00Z"));
    expect(splitDuration(ms)).toEqual({ hours: 23, minutes: 55 });
  });

  it("stays DST-safe across the winter change", () => {
    // 2026-10-25 is the CEST→CET change; the day must still be 23–25h long.
    const ms = msUntilNextRollover(new Date("2026-10-25T02:00:00Z"));
    expect(ms).toBeGreaterThan(0);
    expect(ms).toBeLessThan(26 * 3_600_000);
  });
});

describe("canSkipDay", () => {
  const base = {
    isDemo: false,
    tomorrowItemCount: 30,
    berlinMinutes: 20 * 60,
    overrideActive: false,
  };

  it("allows the skip in the evening with a planned tomorrow", () => {
    expect(canSkipDay(base)).toEqual({ allowed: true });
  });

  it("never allows it in the demo", () => {
    expect(canSkipDay({ ...base, isDemo: true })).toEqual({ allowed: false, reason: "demo" });
  });

  it("blocks an empty tomorrow", () => {
    expect(canSkipDay({ ...base, tomorrowItemCount: 0 })).toEqual({
      allowed: false,
      reason: "no-plan",
    });
  });

  it("blocks just before 18:00 Berlin", () => {
    expect(canSkipDay({ ...base, berlinMinutes: 17 * 60 + 59 })).toEqual({
      allowed: false,
      reason: "too-early",
    });
  });

  it("stays open through midnight until 02:50", () => {
    for (const minutes of [18 * 60, 23 * 60 + 59, 0, 30, 2 * 60 + 49]) {
      expect(canSkipDay({ ...base, berlinMinutes: minutes })).toEqual({ allowed: true });
    }
  });

  it("locks the last ten minutes before the real rollover", () => {
    for (const minutes of [2 * 60 + 50, 2 * 60 + 51, 3 * 60]) {
      expect(canSkipDay({ ...base, berlinMinutes: minutes })).toEqual({
        allowed: false,
        reason: "too-early",
      });
    }
  });

  it("blocks a second skip while one is active", () => {
    expect(canSkipDay({ ...base, overrideActive: true })).toEqual({
      allowed: false,
      reason: "already-skipped",
    });
  });
});


describe("resolveLiveDayKey", () => {
  it("returns today when no override is set", () => {
    expect(resolveLiveDayKey({ dayKey: "2026-09-06", overrideDate: null, isDemo: false })).toEqual({
      dayKey: "2026-09-06",
      overrideActive: false,
    });
  });

  it("pulls a future override forward", () => {
    expect(
      resolveLiveDayKey({ dayKey: "2026-09-06", overrideDate: "2026-09-07", isDemo: false }),
    ).toEqual({ dayKey: "2026-09-07", overrideActive: true });
  });

  it("expires by itself once the real rollover catches up", () => {
    expect(
      resolveLiveDayKey({ dayKey: "2026-09-07", overrideDate: "2026-09-07", isDemo: false }),
    ).toEqual({ dayKey: "2026-09-07", overrideActive: false });
  });

  it("ignores an override for demo tenants", () => {
    expect(
      resolveLiveDayKey({ dayKey: "2026-09-06", overrideDate: "2026-09-07", isDemo: true }),
    ).toEqual({ dayKey: "2026-09-06", overrideActive: false });
  });
});
