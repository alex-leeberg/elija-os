import { describe, expect, it } from "vitest";

import { elijaDayKey } from "../time/berlinNow";
import { kidMessageDayWindow } from "./messageDayWindow";

describe("kidMessageDayWindow", () => {
  it("leaves the live inbox open at the top", () => {
    expect(kidMessageDayWindow("2026-09-13")).toEqual({
      since: "2026-09-13T01:00:00.000Z",
      until: null,
    });
  });

  it("closes a finished day at the next 03:00 Berlin", () => {
    expect(kidMessageDayWindow("2026-09-13", { history: true })).toEqual({
      since: "2026-09-13T01:00:00.000Z",
      until: "2026-09-14T01:00:00.000Z",
    });
  });

  it("uses the winter offset in winter", () => {
    expect(kidMessageDayWindow("2026-12-05", { history: true })).toEqual({
      since: "2026-12-05T02:00:00.000Z",
      until: "2026-12-06T02:00:00.000Z",
    });
  });

  it("stays in lockstep with the day anchor on both clock-change days", () => {
    // The window must never disagree with elijaDayKey — otherwise a sentence
    // would belong to a day the app does not show. (elijaDayKey shifts the
    // rollover by an hour on the two change days; the window follows it.)
    for (const dayKey of ["2026-10-24", "2026-10-25", "2027-03-27", "2027-03-28"]) {
      const { since, until } = kidMessageDayWindow(dayKey, { history: true });
      expect(elijaDayKey(new Date(since))).toBe(dayKey);
      expect(elijaDayKey(new Date(Date.parse(since) - 60_000))).not.toBe(dayKey);
      expect(elijaDayKey(new Date(until!))).not.toBe(dayKey);
      expect(elijaDayKey(new Date(Date.parse(until!) - 60_000))).toBe(dayKey);
    }
  });

  it("starts a pulled-forward live day at the pull (01:00 Berlin)", () => {
    expect(kidMessageDayWindow("2026-11-14", { pulledForwardAt: "2026-11-14T00:00:00.000Z" }).since).toBe(
      "2026-11-14T00:00:00.000Z",
    );
  });
  it("history ignores the pull", () => {
    expect(
      kidMessageDayWindow("2026-11-14", { history: true, pulledForwardAt: "2026-11-14T00:00:00.000Z" }).since,
    ).toBe("2026-11-14T02:00:00.000Z");
  });
});
