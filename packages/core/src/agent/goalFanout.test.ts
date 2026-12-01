import { describe, expect, it } from "vitest";

import {
  GOAL_FANOUT_CEILING,
  expectedRunRowCount,
  failureDetailRows,
  planGoalFanout,
} from "./goalFanout";

const row = (id: string, family_id: string) => ({ id, family_id });
const fleet = (n: number) => Array.from({ length: n }, (_, i) => row(`g${i}`, `f${i}`));
const ids = (rows: ReturnType<typeof fleet>) => new Set(rows.map((r) => r.family_id));

describe("planGoalFanout", () => {
  it("keeps only goals belonging to operational tenants", () => {
    const rows = [row("g1", "real"), row("g2", "sandbox"), row("g3", "rls-smoke")];
    const plan = planGoalFanout(rows, new Set(["real"]));
    expect(plan.rows.map((r) => r.id)).toEqual(["g1"]);
    expect(plan.tenantCount).toBe(1);
    expect(plan.anchor?.id).toBe("g1");
    expect(plan.skippedSynthetic).toBe(2);
    expect(plan.ceilingExceeded).toBe(false);
  });

  it("fails closed when nothing is known to be operational", () => {
    const plan = planGoalFanout([row("g1", "a"), row("g2", "b")], new Set());
    expect(plan.rows).toEqual([]);
    expect(plan.anchor).toBeNull();
    expect(plan.skippedSynthetic).toBe(2);
    expect(expectedRunRowCount(plan, false)).toBe(0);
    expect(expectedRunRowCount(plan, true)).toBe(0);
  });
});

describe("O(1) telemetry scaling", () => {
  it("writes exactly one run row on success, regardless of tenant count", () => {
    for (const n of [1, 5, 25, 100, 500]) {
      const rows = fleet(n);
      const plan = planGoalFanout(rows, ids(rows));
      expect(plan.tenantCount).toBe(n);
      expect(expectedRunRowCount(plan, false)).toBe(1);
    }
  });

  it("adds per-tenant detail rows on failure below the ceiling", () => {
    const rows = fleet(3);
    const plan = planGoalFanout(rows, ids(rows));
    expect(failureDetailRows(plan)).toHaveLength(3);
    expect(expectedRunRowCount(plan, true)).toBe(4); // 1 aggregate + 3 detail
  });

  it("keeps per-tenant failure detail at exactly the ceiling", () => {
    const rows = fleet(GOAL_FANOUT_CEILING);
    const plan = planGoalFanout(rows, ids(rows));
    expect(plan.ceilingExceeded).toBe(false);
    expect(expectedRunRowCount(plan, true)).toBe(GOAL_FANOUT_CEILING + 1);
  });

  it("REGRESSION: above the ceiling it drops detail but NEVER the aggregate row", () => {
    const rows = fleet(500);
    const plan = planGoalFanout(rows, ids(rows));
    expect(plan.ceilingExceeded).toBe(true);
    expect(failureDetailRows(plan)).toEqual([]);
    // The old implementation returned zero rows here, blinding observability.
    expect(plan.anchor).not.toBeNull();
    expect(expectedRunRowCount(plan, true)).toBe(1);
    expect(expectedRunRowCount(plan, false)).toBe(1);
  });

  it("counts tenants, not goal rows, so duplicate rows per tenant cannot inflate", () => {
    const rows = [row("g1", "f1"), row("g2", "f1"), row("g3", "f2")];
    const plan = planGoalFanout(rows, new Set(["f1", "f2"]));
    expect(plan.tenantCount).toBe(2);
    expect(expectedRunRowCount(plan, false)).toBe(1);
  });
});
