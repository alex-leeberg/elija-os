import { describe, expect, it } from "vitest";

import {
  chargeToSegments,
  projectDayLedger,
  projectLedger,
  projectAnchoredDayLedger,
  projectRemainingDayLedger,
  segmentToCharge,
  splitLedger,
} from "./ledger";

describe("segments", () => {
  it("maps charge to lit segments", () => {
    expect(chargeToSegments(0)).toBe(0);
    expect(chargeToSegments(1)).toBe(1);
    expect(chargeToSegments(50)).toBe(3);
    expect(chargeToSegments(100)).toBe(6);
    expect(chargeToSegments(240)).toBe(6);
  });

  it("maps a tapped segment back to a charge", () => {
    expect(segmentToCharge(1)).toBe(16);
    expect(segmentToCharge(3)).toBe(50);
    expect(segmentToCharge(6)).toBe(100);
  });
});

describe("projectLedger", () => {
  it("accumulates deltas and never leaves 0..100", () => {
    const projection = projectLedger(50, [
      { id: "a", energyDelta: 18 },
      { id: "b", energyDelta: 18 },
      { id: "c", energyDelta: 18 },
      { id: "d", energyDelta: 18 },
    ]);
    expect(projection.endCharge).toBe(100);
    expect(projection.netDelta).toBe(72);
  });

  it("flags the first item that crosses the floor", () => {
    const projection = projectLedger(70, [
      { id: "a", energyDelta: -9 },
      { id: "b", energyDelta: -30 },
      { id: "c", energyDelta: -18 },
    ]);
    expect(projection.tippingPointId).toBe("b");
    expect(projection.points[1]?.isTippingPoint).toBe(true);
    expect(projection.points[2]?.isTippingPoint).toBe(false);
  });

  it("derives deltas from legacy fields", () => {
    const projection = projectLedger(100, [
      { id: "a", energyImpact: "drain", cognitiveLoad: 3 },
    ]);
    expect(projection.endCharge).toBe(70);
  });
});

describe("splitLedger", () => {
  it("charges completed items and forecasts the rest", () => {
    const split = splitLedger(100, [
      { id: "a", energyDelta: -18, completedAt: "2026-08-25T07:00:00Z" },
      { id: "b", energyDelta: -18 },
    ]);
    expect(split.current).toBe(82);
    expect(split.remaining).toHaveLength(1);
    expect(split.done).toHaveLength(1);
  });
});

describe("projectDayLedger", () => {
  const routine = [
    { id: "routine", isRoutine: true, energyDelta: -40 },
    { id: "child-a", parentId: "routine", energyDelta: -10 },
    { id: "child-b", parentId: "routine", energyDelta: -20 },
  ];

  it("aggregates routine children without charging the container twice", () => {
    const projection = projectDayLedger(100, routine);
    const routinePoint = projection.points.find((point) => point.id === "routine");

    expect(projection.endCharge).toBe(70);
    expect(projection.netDelta).toBe(-30);
    expect(routinePoint).toMatchObject({ delta: -30, charge: 70 });
  });

  it("reprojects only open children from a manually selected current charge", () => {
    const projection = projectRemainingDayLedger(60, [
      { id: "routine", isRoutine: true, energyDelta: -40 },
      {
        id: "child-a",
        parentId: "routine",
        energyDelta: -10,
        completedAt: "2026-08-27T08:00:00Z",
      },
      { id: "child-b", parentId: "routine", energyDelta: -20 },
    ]);

    expect(projection.currentCharge).toBe(60);
    expect(projection.endCharge).toBe(40);
    expect(projection.points.find((point) => point.id === "routine")?.charge).toBe(40);
  });
});

describe("veto never books energy", () => {
  it("keeps the charge flat for a vetoed drain but books its substitute", () => {
    const projection = projectDayLedger(100, [
      { id: "veto", energyDelta: -30, vetoedAt: "2026-09-02T09:00:00Z" },
      { id: "substitute", energyDelta: -9 },
    ]);
    expect(projection.points[0]?.delta).toBe(0);
    expect(projection.points[0]?.charge).toBe(100);
    expect(projection.endCharge).toBe(91);
  });
});

describe("projectAnchoredDayLedger", () => {
  const items = [
    { id: "early", energyDelta: -18, completedAt: "2026-09-02T07:00:00Z" },
    { id: "late", energyDelta: -9, completedAt: "2026-09-02T12:00:00Z" },
    { id: "open", energyDelta: -18 },
  ];

  it("falls back to the plain day projection without an anchor", () => {
    const projection = projectAnchoredDayLedger({ startCharge: 100, items });
    expect(projection.anchorCharge).toBeNull();
    expect(projection.currentCharge).toBe(73);
    expect(projection.endCharge).toBe(55);
  });

  it("treats the tap as 'now', ignoring pre-anchor completions", () => {
    const projection = projectAnchoredDayLedger({
      startCharge: 100,
      anchor: { charge: 60, at: "2026-09-02T10:00:00Z" },
      items,
    });
    // 60 at 10:00, then the 12:00 completion books -9, the open row forecasts -18.
    expect(projection.currentCharge).toBe(51);
    expect(projection.endCharge).toBe(33);
    // The pre-anchor row keeps its historical trace for the protocol.
    expect(projection.points.find((p) => p.id === "early")?.charge).toBe(82);
  });

  it("ignores a vetoed row after the anchor", () => {
    const projection = projectAnchoredDayLedger({
      startCharge: 100,
      anchor: { charge: 50, at: "2026-09-02T10:00:00Z" },
      items: [{ id: "v", energyDelta: -30, vetoedAt: "2026-09-02T11:00:00Z" }],
    });
    expect(projection.currentCharge).toBe(50);
    expect(projection.endCharge).toBe(50);
  });
});
