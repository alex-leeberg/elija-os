/**
 * Regression guard for the "preserve the past" rule.
 *
 * If any future agent (template-apply UI, AI merge path, Adaptive-Replan v2,
 * Spontaneous Toolbox, ...) calls these helpers, today's already-finished
 * planner items MUST stay untouched and any staged template MUST be shifted
 * forward so it starts no earlier than `now`. See
 * `mem://design/replan-preserves-past`.
 */
import { describe, it, expect } from "vitest";

import {
  applyTemplateSafe,
  projectTemplateToNow,
  shiftItems,
  splitDayAtNow,
  type ScheduledItem,
} from "./dayReplanGuard";
import { berlinDateISO } from "@/lib/time/berlinNow";

// ---------- helpers ----------

/**
 * Build a Date whose Europe/Berlin wall-clock is exactly `dayISO` at `hh:mm`.
 * We pick a day in May (CEST = UTC+2) so the math is stable: Berlin 12:00 →
 * 10:00Z. Avoids importing tz libs into the test.
 */
function berlinAt(dayISO: string, hh: number, mm: number): Date {
  // CEST offset in May 2026 is +02:00.
  const iso = `${dayISO}T${String(hh - 2).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00Z`;
  return new Date(iso);
}

const TODAY = "2026-05-15"; // CEST window
const NOW_NOON = berlinAt(TODAY, 12, 0); // Berlin 12:00 → minute-of-day 720
const NOW_MIN = 12 * 60;

const item = (id: string, start?: string, end?: string, dur?: number): ScheduledItem => ({
  id,
  startTime: start ?? null,
  endTime: end ?? null,
  estimatedDurationMinutes: dur,
});

// ---------- splitDayAtNow ----------

describe("splitDayAtNow", () => {
  it("locks items whose end is at or before now, leaves rest mutable", () => {
    const items = [
      item("past-explicit-end", "08:00", "09:00"),
      item("past-by-duration", "10:00", undefined, 60), // ends 11:00
      item("ends-exactly-at-now", "11:00", "12:00"),
      item("active-spanning-now", "11:30", "12:30"),
      item("future", "14:00", "15:00"),
      item("anchorless"),
    ];
    const { locked, mutable } = splitDayAtNow(items, NOW_MIN);
    expect(locked.map((i) => i.id)).toEqual([
      "past-explicit-end",
      "past-by-duration",
      "ends-exactly-at-now",
    ]);
    expect(mutable.map((i) => i.id)).toEqual([
      "active-spanning-now",
      "future",
      "anchorless",
    ]);
  });

  it("treats items with no time anchor as mutable", () => {
    const { locked, mutable } = splitDayAtNow([item("a")], 600);
    expect(locked).toHaveLength(0);
    expect(mutable).toHaveLength(1);
  });
});

// ---------- shiftItems / projectTemplateToNow ----------

describe("shiftItems", () => {
  it("returns a copy when delta is 0", () => {
    const xs = [item("a", "09:00", "10:00")];
    const out = shiftItems(xs, 0);
    expect(out).not.toBe(xs);
    expect(out[0].startTime).toBe("09:00");
  });

  it("shifts both start and end while preserving offsets", () => {
    const xs = [item("a", "09:00", "10:00"), item("b", "10:30", "11:00")];
    const out = shiftItems(xs, 90);
    expect(out[0].startTime).toBe("10:30");
    expect(out[0].endTime).toBe("11:30");
    expect(out[1].startTime).toBe("12:00");
    expect(out[1].endTime).toBe("12:30");
  });

  it("clamps within day bounds", () => {
    const xs = [item("late", "23:30", "23:45")];
    const out = shiftItems(xs, 120);
    // clamped to 23:59 max
    expect(out[0].startTime).toBe("23:59");
    expect(out[0].endTime).toBe("23:59");
  });
});

describe("projectTemplateToNow", () => {
  it("no-ops when earliest item already starts at or after now", () => {
    const xs = [item("a", "13:00"), item("b", "14:00")];
    const out = projectTemplateToNow(xs, NOW_MIN);
    expect(out[0].startTime).toBe("13:00");
    expect(out[1].startTime).toBe("14:00");
  });

  it("shifts whole template forward so earliest = now, preserving offsets", () => {
    const xs = [item("a", "08:00", "08:30"), item("b", "09:00", "09:15")];
    const out = projectTemplateToNow(xs, NOW_MIN); // delta = 12:00 − 08:00 = 240
    expect(out[0].startTime).toBe("12:00");
    expect(out[0].endTime).toBe("12:30");
    expect(out[1].startTime).toBe("13:00");
    expect(out[1].endTime).toBe("13:15");
  });

  it("returns input unchanged when no items have time anchors", () => {
    const xs = [item("a"), item("b")];
    const out = projectTemplateToNow(xs, NOW_MIN);
    expect(out).toHaveLength(2);
    expect(out[0].startTime).toBeNull();
  });
});

// ---------- applyTemplateSafe ----------

describe("applyTemplateSafe", () => {
  it("for TODAY: preserves the locked past and shifts the staged template to now", () => {
    const existing = [
      item("done-1", "08:00", "09:00"),
      item("done-2", "09:00", "10:00"),
      item("upcoming", "14:00", "15:00"),
    ];
    const staged = [item("t1", "07:00", "07:30"), item("t2", "08:00", "08:30")];
    const out = applyTemplateSafe(existing, staged, { dayDate: TODAY, now: NOW_NOON });

    expect(out.preserved.map((i) => i.id)).toEqual(["done-1", "done-2"]);
    // earliest staged was 07:00; now is 12:00 → shift +300
    expect(out.shiftedByMinutes).toBe(300);
    expect(out.toInsert.map((i) => i.startTime)).toEqual(["12:00", "13:00"]);
  });

  it("for TODAY when template already starts after now: zero shift, full insert", () => {
    const existing = [item("done", "07:00", "08:00")];
    const staged = [item("t1", "13:00", "14:00")];
    const out = applyTemplateSafe(existing, staged, { dayDate: TODAY, now: NOW_NOON });
    expect(out.shiftedByMinutes).toBe(0);
    expect(out.toInsert[0].startTime).toBe("13:00");
    expect(out.preserved.map((i) => i.id)).toEqual(["done"]);
  });

  it("for FUTURE day: bypasses the lock and returns staged untouched", () => {
    // berlinDateISO(NOW_NOON) is TODAY; pass a different dayDate.
    const future = "2099-01-01";
    expect(berlinDateISO(NOW_NOON)).toBe(TODAY);
    const existing = [item("any", "10:00", "11:00")];
    const staged = [item("t1", "07:00", "08:00")];
    const out = applyTemplateSafe(existing, staged, { dayDate: future, now: NOW_NOON });
    expect(out.preserved).toEqual([]);
    expect(out.shiftedByMinutes).toBe(0);
    expect(out.toInsert[0].startTime).toBe("07:00");
  });

  it("for TODAY with anchorless template: no shift, staged returned as-is", () => {
    const existing: ScheduledItem[] = [];
    const staged = [item("free-1"), item("free-2")];
    const out = applyTemplateSafe(existing, staged, { dayDate: TODAY, now: NOW_NOON });
    expect(out.shiftedByMinutes).toBe(0);
    expect(out.toInsert).toHaveLength(2);
  });
});
