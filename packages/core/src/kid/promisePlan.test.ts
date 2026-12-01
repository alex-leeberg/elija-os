import { describe, expect, it } from "vitest";
import { berlinInstant, effectivePromise, promiseInsertIndex, promisesForPlanDate, schoolDayKind, segmentFor } from "./promisePlan";
import { visiblePromises, type WishPromise } from "./wishPromise";

const base: WishPromise = { id: "p", conceptId: "c", label: "Zoo", kind: "day", startedAt: "2026-11-10T09:00:00Z", targetAt: null, targetDate: "2026-11-15", targetTime: "15:00", pausedAt: null, status: "active", messageId: null };

describe("berlinInstant", () => {
  it("handles winter time (UTC+1)", () => expect(new Date(berlinInstant("2026-11-15", "15:00")).toISOString()).toBe("2026-11-15T14:00:00.000Z"));
  it("handles summer time (UTC+2)", () => expect(new Date(berlinInstant("2026-07-05", "15:00")).toISOString()).toBe("2026-07-05T13:00:00.000Z"));
});

describe("effectivePromise", () => {
  it("is an hourglass from 07:00 to the promised time on the day", () => {
    const e = effectivePromise(base, "2026-11-15");
    expect(e.kind).toBe("timer");
    expect(e.startedAt).toBe("2026-11-15T06:00:00.000Z");
    expect(e.targetAt).toBe("2026-11-15T14:00:00.000Z");
  });
  it("stays a sleep chain before the day", () => expect(effectivePromise(base, "2026-11-14").kind).toBe("day"));
  it("without a time stays a day promise", () => expect(effectivePromise({ ...base, targetTime: null }, "2026-11-15").kind).toBe("day"));
  it("is visible as hourglass on the morning of the day", () => {
    const shown = visiblePromises([base], Date.parse("2026-11-15T08:00:00Z"), "2026-11-15");
    expect(shown[0]?.kind).toBe("timer");
  });
});

describe("promiseInsertIndex", () => {
  const rows = [
    { id: "a", position: 0, startTime: "07:00" },
    { id: "b", position: 1, startTime: "08:00" },
    { id: "r", position: 2, startTime: "12:00" }, // routine container (steps nested)
    { id: "c", position: 3, startTime: "16:00" },
  ];
  it("inserts chronologically by the promised time", () => expect(promiseInsertIndex(rows, "15:00")).toBe(3));
  it("goes after a routine starting before the time", () => expect(promiseInsertIndex(rows, "12:30")).toBe(3));
  it("goes first among later rows", () => expect(promiseInsertIndex(rows, "06:30")).toBe(0));
  it("falls back to the 4th place without any times", () => expect(promiseInsertIndex(rows.map((r) => ({ ...r, startTime: null })), "15:00")).toBe(3));
  it("short untimed day → end", () => expect(promiseInsertIndex([{ id: "a", position: 0, startTime: null }], "15:00")).toBe(1));
});

it("segmentFor 15:00 is afternoon", () => expect(segmentFor("15:00")).toBe("afternoon"));
it("only active timed promises of that day are planned", () => {
  expect(promisesForPlanDate([base, { ...base, id: "x", status: "cancelled" }, { ...base, id: "y", targetTime: null }], "2026-11-15").map((p) => p.id)).toEqual(["p"]);
});

describe("schoolDayKind", () => {
  const marks = [{ date: "2026-11-02", kind: "school_holiday", name: "Herbstferien" }, { date: "2026-11-01", kind: "public_holiday", name: "Allerheiligen" }];
  it("weekday outside holidays = school", () => expect(schoolDayKind("2026-11-10", marks).kind).toBe("school"));
  it("weekday in holidays", () => expect(schoolDayKind("2026-11-02", marks)).toEqual({ kind: "school_holiday", name: "Herbstferien" }));
  it("public holiday wins even on Sunday", () => expect(schoolDayKind("2026-11-01", marks).kind).toBe("public_holiday"));
  it("saturday = weekend", () => expect(schoolDayKind("2026-11-14", marks).kind).toBe("weekend"));
});
