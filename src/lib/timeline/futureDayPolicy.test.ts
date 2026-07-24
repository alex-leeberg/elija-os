import { describe, expect, it } from "vitest";

import {
  FUTURE_DAY_ALLOWED_COLUMNS,
  allowedColumnsForDate,
  isColumnAllowedForDate,
  isFutureDay,
} from "./futureDayPolicy";

const NOW = new Date(2026, 4, 25, 14, 0, 0); // 2026-05-25 local

describe("isFutureDay", () => {
  it("returns false for today", () => {
    expect(isFutureDay("2026-05-25", NOW)).toBe(false);
  });

  it("returns false for yesterday", () => {
    expect(isFutureDay("2026-05-24", NOW)).toBe(false);
  });

  it("returns true for tomorrow", () => {
    expect(isFutureDay("2026-05-26", NOW)).toBe(true);
  });

  it("returns true for far future", () => {
    expect(isFutureDay("2099-01-01", NOW)).toBe(true);
  });

  it("returns false for malformed input", () => {
    expect(isFutureDay("not-a-date", NOW)).toBe(false);
  });

  it("accepts Date instances", () => {
    expect(isFutureDay(new Date(2026, 5, 1, 9, 0, 0), NOW)).toBe(true);
  });
});

describe("allowedColumnsForDate", () => {
  it("future day → forward-looking columns only", () => {
    const cols = allowedColumnsForDate("2026-06-01", NOW);
    expect(cols).toEqual(FUTURE_DAY_ALLOWED_COLUMNS);
    expect(cols.has("medication")).toBe(true);
    expect(cols.has("plan")).toBe(true);
    expect(cols.has("document")).toBe(true);
    expect(cols.has("health")).toBe(false);
    expect(cols.has("logbook")).toBe(false);
    expect(cols.has("nutrition")).toBe(false);
  });

  it("today → all columns", () => {
    const cols = allowedColumnsForDate("2026-05-25", NOW);
    expect(cols.has("health")).toBe(true);
    expect(cols.has("logbook")).toBe(true);
    expect(cols.has("nutrition")).toBe(true);
    expect(cols.has("medication")).toBe(true);
  });

  it("past day → all columns", () => {
    const cols = allowedColumnsForDate("2025-01-01", NOW);
    expect(cols.size).toBe(6);
  });
});

describe("isColumnAllowedForDate", () => {
  it("blocks health on future days", () => {
    expect(isColumnAllowedForDate("health", "2026-06-01", NOW)).toBe(false);
  });

  it("allows medication on future days", () => {
    expect(isColumnAllowedForDate("medication", "2026-06-01", NOW)).toBe(true);
  });

  it("allows logbook on past days", () => {
    expect(isColumnAllowedForDate("logbook", "2025-12-01", NOW)).toBe(true);
  });
});
