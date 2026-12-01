import { describe, expect, it } from "vitest";
import { buildDayLogPatch } from "./dayLogPatch";

describe("buildDayLogPatch", () => {
  it("changing the toilet answer writes only the answer", () => {
    expect(buildDayLogPatch("health_observations", { valueText: "both" })).toEqual({ value_text: "both" });
  });
  it("editing the day note never touches sleep or mood", () => {
    expect(buildDayLogPatch("daily_logbook_entries", { valueText: "Guter Tag" })).toEqual({ notes: "Guter Tag" });
  });
  it("changing a food amount keeps its unit", () => {
    expect(buildDayLogPatch("nutrition_log_entries", { valueNumeric: 2 })).toEqual({ amount: 2 });
  });
  it("an empty edit writes nothing", () => {
    expect(buildDayLogPatch("daily_metric_entries", {})).toEqual({});
  });
});
