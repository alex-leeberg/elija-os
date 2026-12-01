import { describe, expect, it } from "vitest";
import { projectEnergyModelV2 } from "./energyModelV2";
import { TIDE_EXAMPLE_DAYS, TIDE_EXAMPLE_START_CHARGE, projectTideExampleDay, tideExampleChartPoints, tideExampleRows } from "./tideExampleDays";

describe("tide example days", () => {
  it("are computed by the real Tide Model, not hardcoded", () => {
    for (const variant of ["birthdayPacked", "birthdayBuffered"] as const) {
      expect(projectTideExampleDay(variant)).toEqual(
        projectEnergyModelV2({ startCharge: TIDE_EXAMPLE_START_CHARGE, items: TIDE_EXAMPLE_DAYS[variant] }),
      );
    }
  });

  it("isolates regulation time while every shared demand stays identical", () => {
    const packedDemands = TIDE_EXAMPLE_DAYS.birthdayPacked;
    const bufferedDemands = TIDE_EXAMPLE_DAYS.birthdayBuffered.filter((item) => item.step.startsWith("drain"));
    expect(bufferedDemands.map(({ id, step, afterglowTendency, durationMinutes, occurrences30d }) => ({ id, step, afterglowTendency, durationMinutes, occurrences30d }))).toEqual(
      packedDemands.map(({ id, step, afterglowTendency, durationMinutes, occurrences30d }) => ({ id, step, afterglowTendency, durationMinutes, occurrences30d })),
    );
    expect(TIDE_EXAMPLE_DAYS.birthdayBuffered.filter((item) => item.step.startsWith("charge"))).toHaveLength(2);

    const packed = projectTideExampleDay("birthdayPacked");
    const buffered = projectTideExampleDay("birthdayBuffered");
    expect(packed.points.map(({ delta, charge, afterglow }) => ({ delta, charge, afterglow }))).toEqual([
      { delta: -18, charge: 62, afterglow: 5 },
      { delta: -9, charge: 53, afterglow: 6 },
      { delta: -18, charge: 35, afterglow: 11 },
    ]);
    expect(buffered.points.map(({ delta, charge, afterglow }) => ({ delta, charge, afterglow }))).toEqual([
      { delta: -18, charge: 62, afterglow: 5 },
      { delta: 9, charge: 71, afterglow: 1 },
      { delta: -9, charge: 62, afterglow: 2 },
      { delta: 15, charge: 77, afterglow: 0 },
      { delta: -18, charge: 59, afterglow: 5 },
    ]);
    expect(buffered.endCharge).toBeGreaterThan(packed.endCharge);
    expect(buffered.morningPenalty).toBeLessThan(packed.morningPenalty);
  });

  it("plots every booking across its real duration and carries charge through gaps", () => {
    expect(tideExampleChartPoints("birthdayBuffered")).toEqual([
      { itemId: "guests", kind: "start", minutes: 600, charge: 80 },
      { itemId: "guests", kind: "end", minutes: 630, charge: 62 },
      { itemId: "quiet-break", kind: "start", minutes: 630, charge: 62 },
      { itemId: "quiet-break", kind: "end", minutes: 660, charge: 71 },
      { itemId: "presents", kind: "start", minutes: 660, charge: 71 },
      { itemId: "presents", kind: "end", minutes: 690, charge: 62 },
      { itemId: "trampoline", kind: "start", minutes: 690, charge: 62 },
      { itemId: "trampoline", kind: "end", minutes: 720, charge: 77 },
      { itemId: "cake", kind: "start", minutes: 720, charge: 77 },
      { itemId: "cake", kind: "end", minutes: 750, charge: 59 },
    ]);
  });

  it("derives every card balance and carry-over change from the projection", () => {
    expect(tideExampleRows("birthdayPacked")).toEqual([
      { itemId: "guests", charge: 62, afterglow: 5, afterglowChange: 5 },
      { itemId: "presents", charge: 53, afterglow: 6, afterglowChange: 1 },
      { itemId: "cake", charge: 35, afterglow: 11, afterglowChange: 5 },
    ]);
    expect(tideExampleRows("birthdayBuffered")).toEqual([
      { itemId: "guests", charge: 62, afterglow: 5, afterglowChange: 5 },
      { itemId: "quiet-break", charge: 71, afterglow: 1, afterglowChange: -4 },
      { itemId: "presents", charge: 62, afterglow: 2, afterglowChange: 1 },
      { itemId: "trampoline", charge: 77, afterglow: 0, afterglowChange: -2 },
      { itemId: "cake", charge: 59, afterglow: 5, afterglowChange: 5 },
    ]);
    for (const variant of ["birthdayPacked", "birthdayBuffered"] as const) {
      const rows = tideExampleRows(variant);
      const chartEnds = tideExampleChartPoints(variant).filter((point) => point.kind === "end");
      expect(chartEnds.map(({ itemId, charge }) => ({ itemId, charge }))).toEqual(rows.map(({ itemId, charge }) => ({ itemId, charge })));
    }
  });
});
