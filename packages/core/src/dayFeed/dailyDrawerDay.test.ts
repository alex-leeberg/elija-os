import { describe, expect, it } from "vitest";

import { resolveDailyDrawerDay } from "./dailyDrawerDay";

describe("resolveDailyDrawerDay", () => {
  it("uses the stored snapshot when the day is in the result", () => {
    const row = { dayDate: "2026-09-10", dominantSymbolSetId: "set-1", energySnapshot: { startCharge: 60 } };
    expect(resolveDailyDrawerDay("2026-09-10", [row])).toBe(row);
  });

  it("still opens the day when no index row came back", () => {
    expect(resolveDailyDrawerDay("2026-09-10", [])).toEqual({
      dayDate: "2026-09-10",
      dominantSymbolSetId: null,
      energySnapshot: null,
    });
  });

  it("tolerates a missing result entirely", () => {
    expect(resolveDailyDrawerDay("2026-01-01", null).dayDate).toBe("2026-01-01");
  });
});
