import { describe, expect, it } from "vitest";

import {
  evaluateBackfillGate,
  monthsBetween,
  DEFAULT_BACKFILL_THRESHOLD_MONTHS,
} from "./backfillGate";

const NOW = new Date("2026-05-28T12:00:00.000Z");

describe("monthsBetween", () => {
  it("counts whole months only", () => {
    expect(monthsBetween(new Date("2026-01-15"), new Date("2026-04-14"))).toBe(2);
    expect(monthsBetween(new Date("2026-01-15"), new Date("2026-04-15"))).toBe(3);
    expect(monthsBetween(new Date("2025-05-28"), new Date("2026-05-28"))).toBe(12);
  });
});

describe("evaluateBackfillGate", () => {
  it("treats missing date as current (allow future items)", () => {
    const r = evaluateBackfillGate({ documentDate: null, now: NOW });
    expect(r).toEqual({ isBackfill: false, ageMonths: null, allowFutureItems: true });
  });

  it("treats malformed date as current", () => {
    const r = evaluateBackfillGate({ documentDate: "not-a-date", now: NOW });
    expect(r.isBackfill).toBe(false);
    expect(r.allowFutureItems).toBe(true);
  });

  it("recent document (< threshold months) → allow future items", () => {
    const r = evaluateBackfillGate({
      documentDate: "2026-03-15", // ~2 months old
      now: NOW,
    });
    expect(r.isBackfill).toBe(false);
    expect(r.ageMonths).toBe(2);
    expect(r.allowFutureItems).toBe(true);
  });

  it("at the threshold boundary (==) → still allow", () => {
    const r = evaluateBackfillGate({
      documentDate: "2025-11-28", // exactly 6 months old
      now: NOW,
      thresholdMonths: 6,
    });
    expect(r.ageMonths).toBe(6);
    expect(r.isBackfill).toBe(false);
    expect(r.allowFutureItems).toBe(true);
  });

  it("older than threshold → backfill mode (skip future items)", () => {
    const r = evaluateBackfillGate({
      documentDate: "2025-05-01", // ~13 months old
      now: NOW,
      thresholdMonths: DEFAULT_BACKFILL_THRESHOLD_MONTHS,
    });
    expect(r.isBackfill).toBe(true);
    expect(r.allowFutureItems).toBe(false);
    expect(r.ageMonths).toBeGreaterThan(6);
  });

  it("custom threshold of 0 → any past document is backfill", () => {
    const r = evaluateBackfillGate({
      documentDate: "2026-04-01",
      now: NOW,
      thresholdMonths: 0,
    });
    expect(r.isBackfill).toBe(true);
  });

  it("future-dated document → never backfill", () => {
    const r = evaluateBackfillGate({
      documentDate: "2027-01-01",
      now: NOW,
    });
    expect(r.isBackfill).toBe(false);
    expect(r.allowFutureItems).toBe(true);
  });
});
