import { describe, expect, it } from "vitest";

import { planBuilderRail } from "./builderResults";

const base = { conceptCount: 3, routineCount: 1, searching: false, query: "", canCreate: true };

describe("planBuilderRail", () => {
  it("always offers the create card, also without a query", () => {
    expect(planBuilderRail(base)).toEqual({
      showEmptyHint: false,
      showCreateCard: true,
      createInitialLabel: "",
    });
  });

  it("prefills the trimmed query as the new activity name", () => {
    const plan = planBuilderRail({ ...base, searching: true, query: "  Klettern " });
    expect(plan.createInitialLabel).toBe("Klettern");
  });

  it("makes the create card the only next step when nothing matches", () => {
    const plan = planBuilderRail({
      ...base,
      conceptCount: 0,
      routineCount: 0,
      searching: true,
      query: "xyz",
    });
    expect(plan).toEqual({
      showEmptyHint: true,
      showCreateCard: true,
      createInitialLabel: "xyz",
    });
  });

  it("keeps the hint away while matching routines are still visible", () => {
    const plan = planBuilderRail({
      ...base,
      conceptCount: 0,
      routineCount: 2,
      searching: true,
      query: "abend",
    });
    expect(plan.showEmptyHint).toBe(false);
  });

  it("hides the create card when the host wired no handler", () => {
    expect(planBuilderRail({ ...base, canCreate: false }).showCreateCard).toBe(false);
  });
});
