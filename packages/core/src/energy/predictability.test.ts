import { describe, expect, it } from "vitest";
import { tallyPredictability } from "./predictability";

describe("tallyPredictability", () => {
  it("morning planning is preparation, not a spontaneous change", () => {
    expect(tallyPredictability(["item_added", "reordered", "completed"])).toEqual({ started: true, spontaneousChanges: 0 });
  });
  it("counts changes after the day started", () => {
    expect(tallyPredictability(["completed", "item_added", "child_vetoed", "completed", "parent_removed"]).spontaneousChanges).toBe(3);
  });
  it("a day that never started is not on plan", () => {
    expect(tallyPredictability([]).started).toBe(false);
  });
});
