import { describe, expect, it } from "vitest";

import { getKiggsTable } from "@/lib/medical/kiggs/lms";
import { buildSomatogramRows, type ChildPoint } from "./somatogramRows";

function mkChild(ageMonths: number, value: number, p3 = value + 1): ChildPoint {
  return { ageMonths, value, p3, source: null, originLabel: null };
}

describe("buildSomatogramRows — child line continuity on zoom", () => {
  const table = getKiggsTable("boys", "weight");

  it("includes ALL child points even when they fall outside the view window", () => {
    const childPoints = [
      mkChild(6, 8),    // left of view
      mkChild(36, 15),  // inside view
      mkChild(120, 35), // right of view
    ];
    const { rows } = buildSomatogramRows({
      table,
      fullDomain: [0, 216],
      viewDomain: [24, 60],
      childPoints,
    });
    const childAges = rows.filter((r) => typeof r.child === "number").map((r) => r.ageMonths);
    expect(childAges).toEqual([6, 36, 120]);
  });

  it("Y-domain ignores off-screen child readings (no axis squashing)", () => {
    const childPoints = [
      mkChild(6, 4),     // far left, very low weight
      mkChild(36, 15),   // in view, normal
      mkChild(120, 80),  // far right, very high
    ];
    const { yDomain } = buildSomatogramRows({
      table,
      fullDomain: [0, 216],
      viewDomain: [24, 60],
      childPoints,
    });
    // Off-screen extremes (4 and 80) must not bleed into the visible Y range.
    expect(yDomain[0]).toBeGreaterThan(4);
    expect(yDomain[1]).toBeLessThan(80);
  });

  it("marks below-P3 points with childRed while keeping them in the data set", () => {
    const childPoints = [mkChild(36, 8, 12)]; // 8 < p3 of 12
    const { rows } = buildSomatogramRows({
      table,
      fullDomain: [0, 216],
      viewDomain: [24, 60],
      childPoints,
    });
    const dot = rows.find((r) => r.ageMonths === 36);
    expect(dot?.child).toBe(8);
    expect(dot?.childRed).toBe(8);
  });

  it("injects an off-grid row carrying the full percentile snapshot when a child age is not sampled", () => {
    const childPoints = [mkChild(35.7, 14, 11)]; // off-grid age
    const { rows } = buildSomatogramRows({
      table,
      fullDomain: [0, 216],
      viewDomain: [24, 60],
      childPoints,
    });
    const row = rows.find((r) => r.ageMonths === 35.7);
    expect(row).toBeDefined();
    expect(typeof row?.P3).toBe("number");
    expect(typeof row?.P97).toBe("number");
    expect(row?.child).toBe(14);
  });

  it("sorts rows by ageMonths (line draws left → right without zig-zag)", () => {
    const childPoints = [mkChild(120, 35), mkChild(6, 8), mkChild(36, 15)];
    const { rows } = buildSomatogramRows({
      table,
      fullDomain: [0, 216],
      viewDomain: [24, 60],
      childPoints,
    });
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].ageMonths).toBeGreaterThanOrEqual(rows[i - 1].ageMonths);
    }
  });

  it("returns a sensible fallback Y-domain when there is no in-view data", () => {
    const { yDomain } = buildSomatogramRows({
      table,
      fullDomain: [0, 216],
      viewDomain: [0.001, 0.002], // empty slice
      childPoints: [],
    });
    expect(yDomain[0]).toBeLessThan(yDomain[1]);
  });
});
