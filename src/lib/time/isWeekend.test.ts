import { describe, expect, it } from "vitest";

import { isWeekend } from "./isWeekend";

describe("isWeekend", () => {
  it("returns true for Saturday", () => {
    // 2026-05-23 is a Saturday
    expect(isWeekend("2026-05-23")).toBe(true);
    expect(isWeekend(new Date("2026-05-23T12:00:00"))).toBe(true);
  });

  it("returns true for Sunday", () => {
    // 2026-05-24 is a Sunday
    expect(isWeekend("2026-05-24")).toBe(true);
  });

  it("returns false for weekdays (Mon-Fri)", () => {
    expect(isWeekend("2026-05-25")).toBe(false); // Mon
    expect(isWeekend("2026-05-26")).toBe(false); // Tue
    expect(isWeekend("2026-05-27")).toBe(false); // Wed
    expect(isWeekend("2026-05-28")).toBe(false); // Thu
    expect(isWeekend("2026-05-29")).toBe(false); // Fri
  });

  it("handles year-boundary weekend (2027-01-02 Sat, 2027-01-03 Sun)", () => {
    expect(isWeekend("2027-01-02")).toBe(true);
    expect(isWeekend("2027-01-03")).toBe(true);
    expect(isWeekend("2027-01-04")).toBe(false);
  });

  it("returns false for invalid input", () => {
    expect(isWeekend("not-a-date")).toBe(false);
    expect(isWeekend(new Date("invalid"))).toBe(false);
  });
});
