import { describe, expect, it } from "vitest";

import { elijaDayStartInstant } from "../planner/dayRollover";
import { clampCuratedMessageIntoDay } from "../snapshot/demoDayRoll";
import { elijaDayKey } from "../time/berlinNow";
import { KID_MESSAGE_SOURCE, kidMessagesSinceDayStart } from "./childMessages";

const row = (id: string, createdAt: string) => ({
  id,
  body: "„Ich möchte nicht.“",
  createdAt,
  acknowledgedAt: null,
  metadata: { source: KID_MESSAGE_SOURCE, kind: "refuse" },
});

describe("kidMessagesSinceDayStart", () => {
  const dayStart = elijaDayStartInstant("2026-09-13").getTime(); // 01:00Z

  it("keeps rows from 03:00 Berlin onwards and drops earlier ones", () => {
    const rows = [
      row("before", "2026-09-13T00:59:00.000Z"), // 02:59 Berlin — previous day
      row("edge", "2026-09-13T01:00:00.000Z"), // 03:00 Berlin — first minute
      row("after", "2026-09-13T09:00:00.000Z"),
    ];
    expect(kidMessagesSinceDayStart(rows, dayStart).map((r) => r.id)).toEqual(["edge", "after"]);
  });

  it("keeps everything while the horizon is still unknown", () => {
    const rows = [row("a", "2026-09-12T22:00:00.000Z")];
    expect(kidMessagesSinceDayStart(rows, 0)).toHaveLength(1);
    expect(kidMessagesSinceDayStart(rows, Number.NaN)).toHaveLength(1);
  });

  it("drops unparsable timestamps instead of showing them forever", () => {
    expect(kidMessagesSinceDayStart([row("bad", "nope")], dayStart)).toEqual([]);
  });

  it("uses the winter horizon in winter (02:00Z)", () => {
    const winter = elijaDayStartInstant("2026-12-05").getTime();
    const rows = [
      row("before", "2026-12-05T01:59:00.000Z"),
      row("after", "2026-12-05T02:00:00.000Z"),
    ];
    expect(kidMessagesSinceDayStart(rows, winter).map((r) => r.id)).toEqual(["after"]);
  });

  it("closes the old day when tomorrow is pulled forward", () => {
    const tomorrow = elijaDayStartInstant("2026-09-14").getTime();
    const rows = [row("today", "2026-09-13T18:00:00.000Z")];
    expect(kidMessagesSinceDayStart(rows, tomorrow)).toEqual([]);
  });
});

describe("clampCuratedMessageIntoDay", () => {
  const now = Date.parse("2026-09-13T16:00:00.000Z"); // 18:00 Berlin

  it("keeps an afternoon sentence on its wall clock", () => {
    const at = clampCuratedMessageIntoDay({
      berlinTime: "14:30:00",
      dayKey: "2026-09-13",
      nowMs: now,
    });
    expect(at).toBe("2026-09-13T12:30:00.000Z");
    expect(elijaDayKey(new Date(at))).toBe("2026-09-13");
  });

  it("never leaves a pre-03:00 sentence below the horizon", () => {
    const at = clampCuratedMessageIntoDay({
      berlinTime: "02:19:40",
      dayKey: "2026-09-13",
      nowMs: now,
    });
    // 02:19 Berlin belongs to this Elija day only on the NEXT calendar date,
    // which is still in the future → the sentence reads as "a minute ago".
    expect(Date.parse(at)).toBe(now - 60_000);
    expect(Date.parse(at)).toBeGreaterThanOrEqual(elijaDayStartInstant("2026-09-13").getTime());
    expect(elijaDayKey(new Date(at))).toBe("2026-09-13");
  });

  it("keeps a pre-03:00 sentence on its wall clock once that moment has passed", () => {
    const at = clampCuratedMessageIntoDay({
      berlinTime: "02:19:40",
      dayKey: "2026-09-13",
      nowMs: Date.parse("2026-09-14T01:00:00.000Z"), // 03:00 Berlin, past 02:19
    });
    expect(at).toBe("2026-09-14T00:19:40.000Z");
    expect(elijaDayKey(new Date(at))).toBe("2026-09-13");
  });


  it("never lands in the future — it clamps to a minute ago", () => {
    const at = clampCuratedMessageIntoDay({
      berlinTime: "23:30:00",
      dayKey: "2026-09-13",
      nowMs: now,
    });
    expect(Date.parse(at)).toBe(now - 60_000);
  });

  it("stays at or after the day start even when 'now' is the day start", () => {
    const dayStart = elijaDayStartInstant("2026-09-13").getTime();
    const at = clampCuratedMessageIntoDay({
      berlinTime: "23:30:00",
      dayKey: "2026-09-13",
      nowMs: dayStart,
    });
    expect(Date.parse(at)).toBeGreaterThanOrEqual(dayStart);
    expect(elijaDayKey(new Date(at))).toBe("2026-09-13");
  });

  it("is winter-safe", () => {
    const at = clampCuratedMessageIntoDay({
      berlinTime: "02:19:00",
      dayKey: "2026-12-05",
      nowMs: Date.parse("2026-12-06T12:00:00.000Z"),
    });
    expect(at).toBe("2026-12-06T01:19:00.000Z");
    expect(elijaDayKey(new Date(at))).toBe("2026-12-05");
  });
});
