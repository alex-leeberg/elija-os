import { describe, expect, it } from "vitest";

import { presetToDateRange } from "./presetToDateRange";

const NOW = new Date("2026-05-28T12:00:00Z");

describe("presetToDateRange", () => {
  it("1w → 7 days back", () => {
    const { fromIso, toIso } = presetToDateRange("1w", NOW);
    expect(toIso).toBe("2026-05-28");
    expect(fromIso).toBe("2026-05-21");
  });

  it("1m / 1q / 1y / 3y match the expected offsets", () => {
    expect(presetToDateRange("1m", NOW).fromIso).toBe("2026-04-28");
    expect(presetToDateRange("1q", NOW).fromIso).toBe("2026-02-27");
    expect(presetToDateRange("1y", NOW).fromIso).toBe("2025-05-28");
    expect(presetToDateRange("3y", NOW).fromIso).toBe("2023-05-29");
  });

  it("all uses dob when provided", () => {
    const dob = new Date("2020-01-15T00:00:00Z");
    expect(presetToDateRange("all", NOW, dob).fromIso).toBe("2020-01-15");
  });

  it("all falls back to ~100y floor when dob is missing", () => {
    const { fromIso } = presetToDateRange("all", NOW, null);
    expect(fromIso.startsWith("19")).toBe(true);
    expect(fromIso < "1930-01-01").toBe(true);
  });
});
