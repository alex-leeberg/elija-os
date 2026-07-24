import { describe, it, expect } from "vitest";

import { dayMatches, compareOp, filterMatchedIsoSet } from "./filterDays";
import type { FilterableDay } from "./filterDays";

function day(partial: Partial<FilterableDay> = {}): FilterableDay {
  return {
    dayDate: "2024-01-01",
    moodAvg: null,
    sleepAvg: null,
    eventCount: 0,
    documentCount: 0,
    plannerCount: 0,
    hasMeltdown: false,
    hasClinic: false,
    hasHoliday: false,
    hasDocument: false,
    hasMedical: false,
    dominantTags: [],
    ...partial,
  };
}

describe("compareOp", () => {
  it("handles every operator", () => {
    expect(compareOp(5, "gte", 4)).toBe(true);
    expect(compareOp(5, "lte", 5)).toBe(true);
    expect(compareOp(5, "gt", 5)).toBe(false);
    expect(compareOp(5, "lt", 6)).toBe(true);
    expect(compareOp(5, "eq", 5)).toBe(true);
  });
});

describe("dayMatches", () => {
  it("returns true when no filters are active", () => {
    expect(dayMatches(day(), [], [])).toBe(true);
  });

  it("matches boolean synthetic tags", () => {
    const d = day({ hasMeltdown: true });
    expect(dayMatches(d, ["meltdown"], [])).toBe(true);
    expect(dayMatches(day(), ["meltdown"], [])).toBe(false);
  });

  it("ANDs multiple tags", () => {
    const d = day({ hasMeltdown: true, hasClinic: true });
    expect(dayMatches(d, ["meltdown", "clinic"], [])).toBe(true);
    expect(dayMatches(day({ hasMeltdown: true }), ["meltdown", "clinic"], [])).toBe(false);
  });

  it("matches numeric tag presence without a condition", () => {
    expect(dayMatches(day({ moodAvg: 6 }), ["mood"], [])).toBe(true);
    expect(dayMatches(day(), ["mood"], [])).toBe(false);
  });

  it("applies deep-filter conditions to numeric tags", () => {
    expect(dayMatches(day({ sleepAvg: 3 }), ["sleep"], [{ tagId: "sleep", op: "lt", value: 4 }])).toBe(true);
    expect(dayMatches(day({ sleepAvg: 8 }), ["sleep"], [{ tagId: "sleep", op: "lt", value: 4 }])).toBe(false);
  });

  it("applies conditions even when tag is not active", () => {
    expect(dayMatches(day({ moodAvg: 9 }), [], [{ tagId: "mood", op: "gte", value: 8 }])).toBe(true);
    expect(dayMatches(day({ moodAvg: 2 }), [], [{ tagId: "mood", op: "gte", value: 8 }])).toBe(false);
  });

  it("filterMatchedIsoSet returns empty when nothing active", () => {
    const set = filterMatchedIsoSet([day({ hasMeltdown: true })], [], []);
    expect(set.size).toBe(0);
  });

  it("filterMatchedIsoSet returns matched iso strings", () => {
    const set = filterMatchedIsoSet(
      [
        day({ dayDate: "2024-01-01", hasMeltdown: true }),
        day({ dayDate: "2024-01-02" }),
      ],
      ["meltdown"],
      [],
    );
    expect(set.has("2024-01-01")).toBe(true);
    expect(set.has("2024-01-02")).toBe(false);
  });

  it("Tier B — matches operator condition against metricAverages", () => {
    const d = day({ metricAverages: { weight: 24.5 } });
    expect(dayMatches(d, ["weight"], [{ tagId: "weight", op: "gte", value: 20 }])).toBe(true);
    expect(dayMatches(d, ["weight"], [{ tagId: "weight", op: "lt", value: 20 }])).toBe(false);
  });

  it("Tier B — rejects when the average is missing", () => {
    expect(dayMatches(day(), ["heart_rate"], [])).toBe(false);
  });

  it("Tier C — presence-only chip matches when metricPresence lists the key", () => {
    const present = day({ metricPresence: ["spo2"] });
    expect(dayMatches(present, ["spo2"], [])).toBe(true);
    expect(dayMatches(day(), ["spo2"], [])).toBe(false);
  });
});
