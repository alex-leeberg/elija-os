import { describe, expect, it } from "vitest";

import { formatRelativeTime } from "./relativeTime";

describe("formatRelativeTime", () => {
  const NOW = 1_700_000_000_000;
  it("returns never when null", () => {
    expect(formatRelativeTime(null, NOW)).toEqual({ key: "history:sync.never", count: 0 });
  });
  it("returns justNow under 5s", () => {
    expect(formatRelativeTime(NOW - 2_000, NOW).key).toBe("history:sync.justNow");
  });
  it("returns seconds under 60s", () => {
    expect(formatRelativeTime(NOW - 30_000, NOW)).toEqual({
      key: "history:sync.secondsAgo",
      count: 30,
    });
  });
  it("returns minutes under 60min", () => {
    expect(formatRelativeTime(NOW - 5 * 60_000, NOW)).toEqual({
      key: "history:sync.minutesAgo",
      count: 5,
    });
  });
  it("returns hours under 24h", () => {
    expect(formatRelativeTime(NOW - 3 * 3_600_000, NOW)).toEqual({
      key: "history:sync.hoursAgo",
      count: 3,
    });
  });
  it("returns days otherwise", () => {
    expect(formatRelativeTime(NOW - 2 * 86_400_000, NOW)).toEqual({
      key: "history:sync.daysAgo",
      count: 2,
    });
  });
  it("clamps negative diffs to justNow", () => {
    expect(formatRelativeTime(NOW + 5000, NOW).key).toBe("history:sync.justNow");
  });
});
