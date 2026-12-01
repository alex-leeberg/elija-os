import { describe, it, expect } from "vitest";

import { evaluateProbe } from "./rlsCanary.server";

const CANARY = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";

describe("evaluateProbe", () => {
  it("reports a clean probe", () => {
    expect(evaluateProbe("health_observations", [{ family_id: CANARY }], CANARY)).toEqual({
      table: "health_observations",
      rowsSeen: 1,
      foreignRows: 0,
      foreignFamilyIds: [],
    });
  });

  it("detects foreign rows and de-duplicates the family ids", () => {
    const probe = evaluateProbe(
      "saved_routines",
      [{ family_id: CANARY }, { family_id: OTHER }, { family_id: OTHER }],
      CANARY,
    );
    expect(probe.foreignRows).toBe(2);
    expect(probe.foreignFamilyIds).toEqual([OTHER]);
  });

  it("treats a null family_id as foreign", () => {
    expect(evaluateProbe("planner_items", [{ family_id: null }], CANARY).foreignRows).toBe(1);
  });

  it("handles an empty result set", () => {
    expect(evaluateProbe("planner_items", [], CANARY).rowsSeen).toBe(0);
  });
});
