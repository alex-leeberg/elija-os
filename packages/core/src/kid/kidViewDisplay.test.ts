import { describe, expect, it } from "vitest";

import {
  effectiveMinDurationSeconds,
  limitUpcoming,
  parseUpcomingCount,
  serializeUpcomingCount,
  upcomingCountOptions,
} from "./kidViewDisplay";

describe("parseUpcomingCount", () => {
  it("treats null/garbage as all", () => {
    expect(parseUpcomingCount(null)).toBe("all");
    expect(parseUpcomingCount(undefined)).toBe("all");
    expect(parseUpcomingCount("3")).toBe("all");
    expect(parseUpcomingCount(-1)).toBe("all");
  });

  it("keeps 0..10 and clamps above", () => {
    expect(parseUpcomingCount(0)).toBe(0);
    expect(parseUpcomingCount(7)).toBe(7);
    expect(parseUpcomingCount(99)).toBe(10);
    expect(parseUpcomingCount(2.4)).toBe(2);
  });
});

describe("serializeUpcomingCount", () => {
  it("round-trips", () => {
    expect(serializeUpcomingCount("all")).toBeNull();
    expect(serializeUpcomingCount(0)).toBe(0);
    expect(serializeUpcomingCount(10)).toBe(10);
    expect(serializeUpcomingCount(42)).toBe(10);
    expect(parseUpcomingCount(serializeUpcomingCount(5))).toBe(5);
  });
});

describe("upcomingCountOptions", () => {
  it("offers 0..10 plus all", () => {
    const options = upcomingCountOptions();
    expect(options).toHaveLength(12);
    expect(options[0]).toBe(0);
    expect(options.at(-1)).toBe("all");
  });
});

describe("limitUpcoming", () => {
  const items = [1, 2, 3, 4, 5];

  it("returns everything for all", () => {
    expect(limitUpcoming(items, "all")).toEqual(items);
  });

  it("slices to the count", () => {
    expect(limitUpcoming(items, 0)).toEqual([]);
    expect(limitUpcoming(items, 2)).toEqual([1, 2]);
    expect(limitUpcoming(items, 10)).toEqual(items);
  });
});

describe("effectiveMinDurationSeconds", () => {
  it("zeroes timers when disabled", () => {
    expect(effectiveMinDurationSeconds(120, true)).toBe(0);
  });

  it("keeps positive planned timers when enabled", () => {
    expect(effectiveMinDurationSeconds(120, false)).toBe(120);
    expect(effectiveMinDurationSeconds(null, false)).toBe(0);
    expect(effectiveMinDurationSeconds(-5, false)).toBe(0);
  });
});
