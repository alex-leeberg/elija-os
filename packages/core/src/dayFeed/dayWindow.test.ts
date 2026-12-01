import { describe, expect, it } from "vitest";

import { dayLogWindow } from "./dayWindow";

describe("dayLogWindow", () => {
  it("uses 03:00 Berlin in winter", () => {
    expect(dayLogWindow("2026-01-15")).toEqual({
      since: "2026-01-15T02:00:00.000Z",
      until: "2026-01-16T02:00:00.000Z",
    });
  });

  it("uses 03:00 Berlin in summer", () => {
    expect(dayLogWindow("2026-09-13")).toEqual({
      since: "2026-09-13T01:00:00.000Z",
      until: "2026-09-14T01:00:00.000Z",
    });
  });

  it("keeps the exact 03:00 boundary on DST weekends", () => {
    expect(dayLogWindow("2026-10-25")).toEqual({
      since: "2026-10-25T01:00:00.000Z",
      until: "2026-10-26T02:00:00.000Z",
    });
  });
});
import { elijaDayStartMs } from "./dayWindow";

describe("pulled-forward day start", () => {
  it("starts tomorrow at the moment the parent pulled it forward (01:00 Berlin)", () => {
    // 2026-11-14 00:00Z = 01:00 Berlin; regular start would be 02:00Z
    expect(new Date(elijaDayStartMs("2026-11-14", "2026-11-14T00:00:00.000Z")).toISOString()).toBe(
      "2026-11-14T00:00:00.000Z",
    );
    expect(dayLogWindow("2026-11-14", { pulledForwardAt: "2026-11-14T00:00:00.000Z" }).since).toBe(
      "2026-11-14T00:00:00.000Z",
    );
  });
  it("ignores a missing or stale pull timestamp", () => {
    expect(new Date(elijaDayStartMs("2026-11-14", null)).toISOString()).toBe("2026-11-14T02:00:00.000Z");
    expect(new Date(elijaDayStartMs("2026-11-14", "2026-11-10T00:00:00.000Z")).toISOString()).toBe(
      "2026-11-14T02:00:00.000Z",
    );
  });

  it("accepts a pull during the 25-hour autumn clock-change day", () => {
    // 2026-10-25 lasts 25 h; pull at 02:30 CET (01:30Z) before 2026-10-26 03:00 (02:00Z).
    expect(new Date(elijaDayStartMs("2026-10-26", "2026-10-25T01:30:00.000Z")).toISOString()).toBe(
      "2026-10-25T01:30:00.000Z",
    );
  });
});
