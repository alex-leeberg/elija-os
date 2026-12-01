import { describe, expect, it } from "vitest";

import { walletRowSummary, walletUpcomingTitle, type WalletRowInput } from "./walletRow";

const base: WalletRowInput = {
  eventCount: 0,
  logbookCount: 0,
  nutritionCount: 0,
  healthCount: 0,
  documentCount: 0,
  plannerCount: 0,
  pendingTodoCount: 0,
  hasMedical: false,
  energySnapshot: null,
};

describe("walletRowSummary", () => {
  it("counts every kind of moment once", () => {
    expect(
      walletRowSummary({ ...base, eventCount: 2, logbookCount: 1, nutritionCount: 3, healthCount: 1, documentCount: 1 })
        .moments,
    ).toBe(8);
  });

  it("rounds and clamps the closing energy", () => {
    expect(walletRowSummary({ ...base, energySnapshot: { endCharge: 62.4 } }).energyPct).toBe(62);
    expect(walletRowSummary({ ...base, energySnapshot: { endCharge: 140 } }).energyPct).toBe(100);
    expect(walletRowSummary({ ...base, energySnapshot: { endCharge: Number.NaN } }).energyPct).toBeNull();
  });

  it("keeps no energy for a day that never closed one", () => {
    expect(walletRowSummary(base).energyPct).toBeNull();
  });

  it("never reports negative counts", () => {
    expect(walletRowSummary({ ...base, eventCount: -4, pendingTodoCount: -1 })).toMatchObject({
      moments: 0,
      pending: 0,
    });
  });
});

describe("walletUpcomingTitle", () => {
  it("prefers the appointment title", () => {
    expect(walletUpcomingTitle({ futureAppointmentTitles: ["  Schlafsprechstunde "], summary: "x" })).toBe(
      "Schlafsprechstunde",
    );
  });

  it("falls back to the day summary", () => {
    expect(walletUpcomingTitle({ futureAppointmentTitles: [" "], eventSummary: "Arztbrief" })).toBe("Arztbrief");
  });

  it("returns null when the day has no name", () => {
    expect(walletUpcomingTitle({})).toBeNull();
  });
});
