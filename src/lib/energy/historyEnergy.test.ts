import { describe, expect, it } from "vitest";

import { resolveHistoryEnergySnapshot } from "./historyEnergy";

const frozen = { startCharge: 61, endCharge: 44, tippingPointId: "tip", source: "manual" as const };
const reconstructed = { startCharge: 52, endCharge: 39, tippingPointId: null, source: "logbook" as const };

describe("resolveHistoryEnergySnapshot", () => {
  it("always preserves an existing frozen snapshot", () => {
    expect(resolveHistoryEnergySnapshot({ frozen, reconstructed, isClosedDay: true, hasDayEvidence: true })).toBe(frozen);
  });

  it("reconstructs only an evidenced closed day", () => {
    expect(resolveHistoryEnergySnapshot({ frozen: null, reconstructed, isClosedDay: true, hasDayEvidence: true })).toEqual(reconstructed);
  });

  it.each([
    { isClosedDay: false, hasDayEvidence: true },
    { isClosedDay: true, hasDayEvidence: false },
  ])("does not invent a snapshot for an open or empty day", (guard) => {
    expect(resolveHistoryEnergySnapshot({ frozen: null, reconstructed, ...guard })).toBeNull();
  });
});