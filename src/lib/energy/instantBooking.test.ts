import { describe, expect, it } from "vitest";

import { bookLedgerMutation } from "./instantBooking";
import type { EnergyLedgerState } from "@/server/energyLedger.server";

const item = (id: string, delta: number, extra: Record<string, unknown> = {}) => ({
  id,
  label: id,
  startTime: null,
  completedAt: null,
  delta,
  hasOverride: false,
  charge: 100,
  isTippingPoint: false,
  parentId: null,
  isRoutine: false,
  vetoedAt: null,
  conceptId: null,
  ...extra,
});

const base = (): EnergyLedgerState =>
  ({
    planDate: "2026-09-07",
    startCharge: 100,
    currentCharge: 100,
    endCharge: 60,
    reasons: [],
    source: "default",
    manualLevel: null,
    manualSetAt: null,
    hasHealthSetup: false,
    vitalsExpanded: false,
    tippingPointId: null,
    tippingPointLabel: null,
    items: [item("a", -20), item("b", -20)],
  }) as unknown as EnergyLedgerState;

describe("bookLedgerMutation", () => {
  it("books a completion into the current charge immediately", () => {
    const next = bookLedgerMutation(base(), {
      kind: "complete",
      itemId: "a",
      at: "2026-09-07T08:00:00.000Z",
    });
    expect(next.currentCharge).toBe(80);
    expect(next.endCharge).toBe(60);
    expect(next.items[0]?.completedAt).toBe("2026-09-07T08:00:00.000Z");
  });

  it("undoing a completion gives the energy back to the forecast", () => {
    const done = bookLedgerMutation(base(), {
      kind: "complete",
      itemId: "a",
      at: "2026-09-07T08:00:00.000Z",
    });
    const undone = bookLedgerMutation(done, { kind: "undo", itemId: "a" });
    expect(undone.currentCharge).toBe(100);
    expect(undone.items[0]?.completedAt).toBeNull();
  });

  it("a veto books nothing at all", () => {
    const next = bookLedgerMutation(base(), {
      kind: "veto",
      itemId: "a",
      at: "2026-09-07T08:00:00.000Z",
    });
    expect(next.currentCharge).toBe(100);
    expect(next.endCharge).toBe(80);
  });

  it("rolls a failed veto back into the forecast", () => {
    const vetoed = bookLedgerMutation(base(), {
      kind: "veto",
      itemId: "a",
      at: "2026-09-07T08:00:00.000Z",
    });
    const restored = bookLedgerMutation(vetoed, { kind: "undoVeto", itemId: "a" });
    expect(restored.currentCharge).toBe(100);
    expect(restored.endCharge).toBe(60);
    expect(restored.items[0]?.vetoedAt).toBeNull();
  });

  it("a cost change re-projects the rest of the day", () => {
    const next = bookLedgerMutation(base(), { kind: "delta", itemId: "b", delta: -40 });
    expect(next.endCharge).toBe(40);
    expect(next.items[1]?.hasOverride).toBe(true);
  });

  it("a morning correction replaces the baseline and drops the now-anchor", () => {
    const anchored = {
      ...base(),
      manualLevel: 66,
      manualSetAt: "2026-09-07T09:00:00.000Z",
    } as EnergyLedgerState;
    const next = bookLedgerMutation(anchored, { kind: "startCharge", charge: 50 });
    expect(next.startCharge).toBe(50);
    expect(next.manualLevel).toBe(50);
    expect(next.manualSetAt).toBeNull();
    expect(next.currentCharge).toBe(50);
    expect(next.endCharge).toBe(10);
  });

  it("marks the row where the day crosses the safety floor", () => {
    const state = {
      ...base(),
      items: [item("a", -40), item("b", -40)],
    } as EnergyLedgerState;
    const next = bookLedgerMutation(state, { kind: "delta", itemId: "b", delta: -40 });
    expect(next.tippingPointId).toBe("b");
  });

  it("clears only the manual anchor and keeps completed bookings", () => {
    const anchored = {
      ...base(),
      manualLevel: 65,
      manualSetAt: "2026-09-07T09:00:00.000Z",
      items: [item("a", -20, { completedAt: "2026-09-07T08:00:00.000Z" }), item("b", -20)],
    } as EnergyLedgerState;
    const next = bookLedgerMutation(anchored, { kind: "clearAnchor" });
    expect(next.manualLevel).toBeNull();
    expect(next.manualSetAt).toBeNull();
    expect(next.items[0]?.completedAt).toBe("2026-09-07T08:00:00.000Z");
  });
});

describe("round trips leave the account where it started", () => {
  it("rolling a failed morning correction back restores the projection", () => {
    const start = base();
    const changed = bookLedgerMutation(start, { kind: "startCharge", charge: 40 });
    expect(changed.currentCharge).toBe(40);
    const rolledBack = bookLedgerMutation(changed, {
      kind: "startCharge",
      charge: start.startCharge,
    });
    expect(rolledBack.startCharge).toBe(start.startCharge);
    expect(rolledBack.currentCharge).toBe(start.currentCharge);
    expect(rolledBack.endCharge).toBe(start.endCharge);
  });

  it("ticking a routine off and on again ends at the starting charge", () => {
    const state = {
      ...base(),
      items: [
        item("r", 0, { isRoutine: true }),
        item("r1", -15, { parentId: "r" }),
        item("r2", -10, { parentId: "r" }),
      ],
    } as EnergyLedgerState;
    const done = bookLedgerMutation(state, {
      kind: "complete",
      itemId: "r",
      at: "2026-09-07T08:00:00.000Z",
    });
    expect(done.currentCharge).toBe(75);
    const undone = bookLedgerMutation(done, { kind: "undo", itemId: "r" });
    expect(undone.currentCharge).toBe(100);
    expect(undone.items.every((i) => i.completedAt === null)).toBe(true);
  });
});
