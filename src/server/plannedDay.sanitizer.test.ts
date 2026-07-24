/**
 * v4 — sanitizer for patches against `planned_day_items`.
 *
 * Pure-logic guard that enforces the DB CHECK constraint
 *     `start_time IS NULL OR start_time_is_fixed = true`
 * client-side before the write hits Postgres.
 */
import { describe, expect, it } from "vitest";

import { sanitizePlannedDayItemPatch } from "@/server/plannedDay.server";

describe("sanitizePlannedDayItemPatch", () => {
  it("forces start_time / end_time to null when the row is becoming flexible", () => {
    const out = sanitizePlannedDayItemPatch({
      start_time_is_fixed: false,
      start_time: "08:00:00",
      end_time: "08:30:00",
    });
    expect(out.start_time).toBeNull();
    expect(out.end_time).toBeNull();
    expect(out.start_time_is_fixed).toBe(false);
  });

  it("preserves start_time when the row is being fixed in the same patch", () => {
    const out = sanitizePlannedDayItemPatch({
      start_time_is_fixed: true,
      start_time: "08:00:00",
    });
    expect(out.start_time).toBe("08:00:00");
    expect(out.start_time_is_fixed).toBe(true);
  });

  it("preserves start_time on an already-fixed row when start_time_is_fixed isn't part of the patch", () => {
    const out = sanitizePlannedDayItemPatch(
      { start_time: "09:15:00" },
      { start_time_is_fixed: true },
    );
    expect(out.start_time).toBe("09:15:00");
  });

  it("drops start_time on an already-flexible row when start_time_is_fixed isn't part of the patch", () => {
    const out = sanitizePlannedDayItemPatch(
      { start_time: "09:15:00" },
      { start_time_is_fixed: false },
    );
    expect(out.start_time).toBeNull();
  });

  it("clamps >=24:00 values to null on fixed rows (DB CHECK belt-and-braces)", () => {
    const out = sanitizePlannedDayItemPatch({
      start_time_is_fixed: true,
      start_time: "24:00:00",
      end_time: "25:30:00",
    });
    expect(out.start_time).toBeNull();
    expect(out.end_time).toBeNull();
  });

  it("passes through unrelated fields untouched", () => {
    const out = sanitizePlannedDayItemPatch({
      label: "Frühstück",
      symbol: "🍞",
      position: 3,
      estimated_duration_minutes: 20,
    });
    expect(out).toEqual({
      label: "Frühstück",
      symbol: "🍞",
      position: 3,
      estimated_duration_minutes: 20,
    });
  });
});
