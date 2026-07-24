import { afterEach, describe, expect, it } from "vitest";

import {
  berlinDateISO,
  berlinHHMM,
  berlinMinutesOfDay,
  hhmmToMinutes,
  now,
  setNowProvider,
} from "./berlinNow";

afterEach(() => setNowProvider(() => new Date()));

describe("berlinNow primitives", () => {
  it("formats HH:MM in Europe/Berlin for a fixed UTC instant", () => {
    // 2024-06-15T10:07:00Z → 12:07 CEST
    const at = new Date("2024-06-15T10:07:00Z");
    expect(berlinHHMM(at)).toBe("12:07");
    expect(berlinMinutesOfDay(at)).toBe(12 * 60 + 7);
    expect(berlinDateISO(at)).toBe("2024-06-15");
  });

  it("uses the injected now provider", () => {
    const fixed = new Date("2024-01-01T09:30:00Z");
    setNowProvider(() => fixed);
    expect(now()).toBe(fixed);
    expect(berlinHHMM()).toBe("10:30"); // CET (winter)
  });

  it("parses HH:MM into minutes", () => {
    expect(hhmmToMinutes("06:35")).toBe(6 * 60 + 35);
    expect(hhmmToMinutes("23:59:30")).toBe(23 * 60 + 59);
    expect(hhmmToMinutes(null)).toBeNull();
    expect(hhmmToMinutes("nope")).toBeNull();
  });
});
