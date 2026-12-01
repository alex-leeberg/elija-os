import { describe, expect, it } from "vitest";

import { buildEnergyAccount, reconcileFrozenEnergyAccount } from "./account";
import { chargeToSegments, segmentToCharge } from "./ledger";

describe("segment round-trip", () => {
  it("lights exactly the tapped segment", () => {
    for (let segment = 1; segment <= 6; segment += 1) {
      expect(chargeToSegments(segmentToCharge(segment))).toBe(segment);
    }
  });
});

describe("buildEnergyAccount", () => {
  const items = [
    { id: "school", label: "Schule", energyDelta: -18, completedAt: "2026-09-03T08:00:00Z" },
    { id: "trains", label: "Züge", energyDelta: 9, completedAt: "2026-09-03T10:00:00Z" },
    { id: "lunch", label: "Essen", energyDelta: 0, completedAt: "2026-09-03T12:00:00Z" },
    { id: "open", label: "Bad", energyDelta: -9 },
  ];

  it("splits bookings into plus / minus / neutral and keeps the identity", () => {
    const account = buildEnergyAccount({ startCharge: 80, items });
    expect(account.start).toBe(80);
    expect(account.minus).toBe(18);
    expect(account.plus).toBe(9);
    expect(account.neutralCount).toBe(1);
    expect(account.correction).toBe(0);
    expect(account.current).toBe(71);
    expect(account.current).toBe(account.start + account.plus - account.minus + account.correction);
    expect(account.forecastEnd).toBe(62);
    expect(account.hasBookings).toBe(true);
  });

  it("turns a manual tap into an explicit correction entry", () => {
    const account = buildEnergyAccount({
      startCharge: 80,
      anchor: { charge: 50, at: "2026-09-03T13:00:00Z" },
      items,
    });
    expect(account.current).toBe(50);
    // 80 + 9 - 18 = 71 computed, tapped 50 → -21 correction.
    expect(account.correction).toBe(-21);
    expect(account.correctionEntry?.delta).toBe(-21);
    expect(account.current).toBe(account.start + account.plus - account.minus + account.correction);
  });

  it("folds a negative correction into the minus pill so the pills add up", () => {
    const account = buildEnergyAccount({
      startCharge: 80,
      anchor: { charge: 50, at: "2026-09-03T13:00:00Z" },
      items,
    });
    expect(account.minusTotal).toBe(39); // 18 booked + 21 corrected
    expect(account.plusTotal).toBe(9);
    expect(account.current).toBe(account.start + account.plusTotal - account.minusTotal);
    expect(account.minusEntries[0]?.kind).toBe("correction");
    expect(account.plusEntries.some((entry) => entry.kind === "correction")).toBe(false);
  });

  it("folds a positive correction into the plus pill", () => {
    const account = buildEnergyAccount({
      startCharge: 80,
      anchor: { charge: 90, at: "2026-09-03T13:00:00Z" },
      items,
    });
    expect(account.correction).toBe(19);
    expect(account.plusTotal).toBe(28);
    expect(account.minusTotal).toBe(18);
    expect(account.current).toBe(account.start + account.plusTotal - account.minusTotal);
    expect(account.plusEntries[0]?.kind).toBe("correction");
  });

  it("keeps a downward tap on the minus side even when the battery bottoms out", () => {
    const drained = [
      { id: "a", energyDelta: -60, completedAt: "2026-09-03T08:00:00Z" },
      { id: "b", energyDelta: -60, completedAt: "2026-09-03T09:00:00Z" },
    ];
    const account = buildEnergyAccount({
      startCharge: 100,
      anchor: { charge: 16, at: "2026-09-03T10:00:00Z" },
      items: drained,
    });
    // Booked before the tap: -80 → the account said 20, the parent tapped 16,
    // so the finger LOWERED it: the correction must be negative.
    expect(account.correction).toBe(-4);
    expect(account.minusEntries[0]?.kind).toBe("correction");
    expect(account.plusEntries).toHaveLength(0);
    // The battery could not hold the arithmetic — that is the residual, not a
    // manual correction.
    expect(account.current).toBe(16);
    expect(account.start - account.minusTotal + account.plusTotal).toBe(account.current);
    expect(account.clampResidual).toBe(0);
  });

  it("never moves the correction when a row is completed after the tap", () => {
    const before = buildEnergyAccount({
      startCharge: 80,
      anchor: { charge: 50, at: "2026-09-03T13:00:00Z" },
      items,
    });
    const after = buildEnergyAccount({
      startCharge: 80,
      anchor: { charge: 50, at: "2026-09-03T13:00:00Z" },
      items: [...items, { id: "late", energyDelta: -12, completedAt: "2026-09-03T14:00:00Z" }],
    });
    expect(after.correction).toBe(before.correction);
    expect(after.minusTotal).toBe(before.minusTotal + 12);
    expect(after.current).toBe(before.current - 12);
  });


  it("books nothing for a vetoed row and shows no pills before the first tick-off", () => {
    const account = buildEnergyAccount({
      startCharge: 100,
      items: [
        { id: "v", energyDelta: -30, vetoedAt: "2026-09-03T09:00:00Z" },
        { id: "open", energyDelta: -9 },
      ],
    });
    expect(account.minus).toBe(0);
    expect(account.current).toBe(100);
    expect(account.hasBookings).toBe(false);
  });

  it("never books a routine container on top of its children", () => {
    const account = buildEnergyAccount({
      startCharge: 100,
      items: [
        { id: "routine", isRoutine: true, energyDelta: -40, completedAt: "2026-09-03T07:00:00Z" },
        {
          id: "child",
          parentId: "routine",
          energyDelta: -18,
          completedAt: "2026-09-03T07:10:00Z",
        },
      ],
    });
    expect(account.minus).toBe(18);
    expect(account.current).toBe(82);
  });

  it("lists a hard-start transition before the draining activity it belongs to", () => {
    const account = buildEnergyAccount({
      startCharge: 80,
      items: [
        {
          id: "teeth",
          label: "Zähne putzen",
          energyDelta: -9,
          transitionCost: -3,
          completedAt: "2026-10-06T07:00:00Z",
        },
      ],
    });
    expect(account.minusTotal).toBe(12);
    expect(account.current).toBe(68);
    expect(account.minusEntries.map((entry) => [entry.kind, entry.label, entry.delta])).toEqual([
      ["transition", "Zähne putzen", -3],
      ["activity", "Zähne putzen", -9],
    ]);
  });
});

describe("talker bookings", () => {
  const items = [
    { id: "school", label: "Schule", energyDelta: -18, completedAt: "2026-09-03T08:00:00Z" },
    {
      id: "talk:1",
      label: "Es ist zu laut",
      energyDelta: -9,
      completedAt: "2026-09-03T09:00:00Z",
      entryKind: "talk" as const,
    },
    {
      id: "talk:2",
      label: "Ich bin leer",
      energyDelta: 9,
      completedAt: "2026-09-03T10:00:00Z",
      entryKind: "talk" as const,
    },
  ];

  it("books a Talker sentence on the same account as the cards", () => {
    const account = buildEnergyAccount({ startCharge: 80, items });
    expect(account.minus).toBe(27);
    expect(account.plus).toBe(9);
    expect(account.current).toBe(62);
    expect(account.minusEntries.map((entry) => entry.kind)).toEqual(["activity", "talk"]);
    expect(account.plusEntries[0]?.kind).toBe("talk");
  });

  it("releases the booking once the parent takes it back", () => {
    const account = buildEnergyAccount({
      startCharge: 80,
      items: items.filter((item) => item.id !== "talk:1"),
    });
    expect(account.minus).toBe(18);
    expect(account.current).toBe(71);
  });
});

describe("reconcileFrozenEnergyAccount", () => {
  const detailed = buildEnergyAccount({
    startCharge: 70,
    items: [
      { id: "school", label: "Schule", conceptId: "school", energyDelta: -20, completedAt: "2026-09-03T08:00:00Z" },
      { id: "break", label: "Pause", conceptId: "break", energyDelta: 10, completedAt: "2026-09-03T10:00:00Z" },
    ],
  });

  it("pins the frozen statement while preserving itemised receipts", () => {
    const result = reconcileFrozenEnergyAccount(detailed, { startCharge: 80, endCharge: 55 });
    expect(result.start).toBe(80);
    expect(result.current).toBe(55);
    expect(result.forecastEnd).toBe(55);
    expect(result.minusEntries).toEqual(detailed.minusEntries);
    expect(result.plusEntries).toEqual(detailed.plusEntries);
    expect(result.clampResidual).toBe(
      result.current - (result.start + result.plus - result.minus + result.correction),
    );
  });

  it("keeps the original account when snapshot and reconstruction agree", () => {
    expect(
      reconcileFrozenEnergyAccount(detailed, {
        startCharge: detailed.start,
        endCharge: detailed.current,
      }),
    ).toBe(detailed);
  });

  it("falls back to a frozen net statement when no receipts exist", () => {
    const result = reconcileFrozenEnergyAccount(null, { startCharge: 80, endCharge: 92 });
    expect(result.plus).toBe(12);
    expect(result.minus).toBe(0);
    expect(result.plusEntries).toEqual([]);
    expect(result.current).toBe(92);
    expect(result.hasBookings).toBe(true);
  });
});
