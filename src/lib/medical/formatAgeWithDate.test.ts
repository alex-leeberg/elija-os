import { describe, expect, it } from "vitest";

import { dateFromDobAndAgeMonths, formatAgeWithDate } from "./formatAgeWithDate";

describe("formatAgeWithDate", () => {
  it("formats < 1 year strictly in months with bracketed date", () => {
    const r = formatAgeWithDate(8.3, new Date("2026-06-15T10:00:00Z"));
    expect(r.age).toBe("8 mo");
    expect(r.date).toBe("15.06.2026");
    expect(r.combined).toBe("8 mo (15.06.2026)");
  });

  it("formats >= 1 year with 1 decimal year", () => {
    const r = formatAgeWithDate(92.4, new Date("2026-06-15T10:00:00Z"));
    expect(r.age).toBe("7.7 y");
    expect(r.combined).toBe("7.7 y (15.06.2026)");
  });

  it("boundary: 11.9 mo stays months, 12.0 mo flips to years", () => {
    expect(formatAgeWithDate(11.9, new Date(2026, 5, 15)).age).toBe("12 mo");
    expect(formatAgeWithDate(12, new Date(2026, 5, 15)).age).toBe("1.0 y");
    expect(formatAgeWithDate(12.1, new Date(2026, 5, 15)).age).toBe("1.0 y");
  });

  it("falls back to em-dash for missing date", () => {
    expect(formatAgeWithDate(24, null).date).toBe("—");
  });

  it("pads day + month with leading zeros", () => {
    const r = formatAgeWithDate(24, new Date(2026, 0, 5));
    expect(r.date).toBe("05.01.2026");
  });
});

describe("dateFromDobAndAgeMonths", () => {
  it("returns DoB + N months for a whole-month pivot", () => {
    const d = dateFromDobAndAgeMonths("2020-01-15", 24);
    expect(d?.getFullYear()).toBe(2022);
    expect(d?.getMonth()).toBe(0);
    expect(d?.getDate()).toBe(15);
  });

  it("returns null for missing DoB", () => {
    expect(dateFromDobAndAgeMonths(null, 12)).toBeNull();
  });
});
