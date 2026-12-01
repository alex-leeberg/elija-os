import { describe, expect, it } from "vitest";

import { activityEnergyDelta, bookedTransitionCost, projectDayLedger, type LedgerItem } from "./ledger";
import { projectTideSequenceExample } from "./tideExampleDays";
import {
  SEQUENCE_BRIDGE_DELTA,
  analyzeLiveSequence,
  TIDE_SEQUENCE_FLOOR,
  bridgeWhatIf,
  chargeCurve,
  effectiveSequenceStep,
  findSequencePatterns,
  sequenceKind,
} from "./tideSequence";

describe("sequenceKind", () => {
  it("calls neutral and charging steps calm, unknown stays unknown", () => {
    expect(["drain2", "drain1", "neutral", "charge1", "charge2", null, "legacy"].map(sequenceKind)).toEqual([
      "drain", "drain", "calm", "calm", "calm", "unknown", "unknown",
    ]);
  });
});

describe("effectiveSequenceStep", () => {
  it("prefers the label, else the sign of the booking, never guesses from zero", () => {
    expect(effectiveSequenceStep({ step: "charge1", bookedDelta: -12 })).toBe("charge1");
    expect(effectiveSequenceStep({ step: null, bookedDelta: -15 })).toBe("drain2");
    expect(effectiveSequenceStep({ step: "legacy", bookedDelta: 6 })).toBe("charge1");
    expect(effectiveSequenceStep({ step: null, bookedDelta: 0 })).toBeNull();
    expect(effectiveSequenceStep({ step: null, bookedDelta: null })).toBeNull();
  });
});

describe("findSequencePatterns", () => {
  it("finds a bridge after a drain and a stack of two drains", () => {
    const p = findSequencePatterns([
      { id: "school", step: "drain2" },
      { id: "car", step: "neutral" },
      { id: "shopping", step: "drain1" },
      { id: "homework", step: "drain1" },
    ]);
    expect(p.bridges).toEqual([{ afterId: "school", bridgeId: "car" }]);
    expect(p.stacks).toEqual([{ firstId: "shopping", secondId: "homework" }]);
  });

  it("skips vetoed rows (they never happened) and never warns without energy evidence", () => {
    const p = findSequencePatterns([
      { id: "a", step: "drain2" },
      { id: "vetoed", step: "charge2", vetoed: true },
      { id: "b", step: "drain1" },
      { id: "unknown", step: null },
      { id: "c", step: "drain1" },
    ]);
    expect(p.stacks).toEqual([{ firstId: "a", secondId: "b" }]);
    expect(p.bridges).toEqual([]);
  });
});

describe("chargeCurve", () => {
  it("marks the first floor crossing like the live ledger", () => {
    const c = chargeCurve(50, [{ id: "a", delta: -10 }, { id: "b", delta: -10 }, { id: "c", delta: 20 }]);
    expect(TIDE_SEQUENCE_FLOOR).toBe(34);
    expect(c.points.map((p) => p.charge)).toEqual([40, 30, 50]);
    expect(c.tippingId).toBe("b");
    expect(c.trough).toEqual({ id: "b", charge: 30 });
    expect(c.belowFloor).toBe(true);
  });

  it("clamps to the 0..100 battery", () => {
    expect(chargeCurve(95, [{ id: "a", delta: 15 }, { id: "b", delta: -200 }]).points.map((p) => p.charge)).toEqual([100, 0]);
  });
});

describe("bridgeWhatIf", () => {
  it("a 30-minute calm bridge books +9 and keeps the afternoon above the floor", () => {
    expect(SEQUENCE_BRIDGE_DELTA).toBe(9);
    const steps = [{ id: "school", delta: -18 }, { id: "shopping", delta: -9 }, { id: "homework", delta: -9 }];
    const w = bridgeWhatIf(60, steps, "school")!;
    expect(w.before.trough?.charge).toBe(24);
    expect(w.after.trough?.charge).toBe(33);
    expect(w.troughGain).toBe(9);
    expect(w.avoidsTipping).toBe(false);
    const w2 = bridgeWhatIf(68, steps, "school")!;
    expect(w2.before.belowFloor).toBe(true);
    expect(w2.after.belowFloor).toBe(false);
    expect(w2.avoidsTipping).toBe(true);
  });

  it("returns null for an unknown anchor", () => {
    expect(bridgeWhatIf(60, [{ id: "a", delta: -9 }], "missing")).toBeNull();
  });
});

describe("sequence example on /energie", () => {
  it("same activities and same evening, but only the stacked order tips", () => {
    const stacked = projectTideSequenceExample("stacked");
    const bridged = projectTideSequenceExample("bridged");
    expect(stacked.items.map((i) => i.id).sort()).toEqual(bridged.items.map((i) => i.id).sort());
    expect(stacked.curve.points.map((p) => p.charge)).toEqual([44, 35, 26, 41]);
    expect(bridged.curve.points.map((p) => p.charge)).toEqual([44, 59, 50, 41]);
    expect(stacked.curve.endCharge).toBe(bridged.curve.endCharge);
    expect(stacked.projection.morningPenalty).toBe(bridged.projection.morningPenalty);
    expect(stacked.curve.tippingId).toBe("homework");
    expect(bridged.curve.belowFloor).toBe(false);
    expect(stacked.patterns.stacks).toEqual([{ firstId: "school", secondId: "shopping" }, { firstId: "shopping", secondId: "homework" }]);
    expect(bridged.patterns.bridges).toEqual([{ afterId: "school", bridgeId: "trampoline" }]);
  });
});

describe("analyzeLiveSequence (parents' Live battery)", () => {
  const ledgerItems: Array<LedgerItem & { energyStepV2: string }> = [
    { id: "school", label: "Schule", completedAt: "2026-11-17T12:00:00Z", energyDelta: -18, energyStepV2: "drain2" },
    { id: "shopping", label: "Einkaufen", energyDelta: -9, transitionCost: -3, energyStepV2: "drain1" },
    { id: "homework", label: "Hausaufgaben", energyDelta: -9, energyStepV2: "drain1" },
    { id: "talk", label: "Ich will Pause", energyDelta: 0, completedAt: "2026-11-17T12:10:00Z", energyStepV2: "neutral" },
    { id: "trampoline", label: "Trampolin", energyDelta: 18, energyStepV2: "charge2" },
  ];
  const ledger = projectDayLedger(60, ledgerItems);
  // The exact shape the server hands to the battery card.
  const items = ledgerItems.map((item) => ({
    ...item,
    label: item.label ?? null,
    isTalk: item.id === "talk",
    delta: activityEnergyDelta(item),
    transitionCost: bookedTransitionCost(item),
  }));

  it("finds the pinch point right after the step that just finished", () => {
    const live = analyzeLiveSequence({ currentCharge: ledger.currentCharge, items });
    expect(live.openCount).toBe(3);
    expect(live.rated).toBe(3);
    expect(live.nextStack).toEqual({ first: { id: "school", label: "Schule" }, second: { id: "shopping", label: "Einkaufen" } });
    expect(live.bridges).toBe(1);
  });

  it("its 'before' value is the ledger's own forecast at the pinch point, the buffer lifts it by 9", () => {
    const live = analyzeLiveSequence({ currentCharge: ledger.currentCharge, items });
    expect(live.whatIf?.before).toBe(ledger.points.find((p) => p.id === "shopping")?.charge);
    expect(live.whatIf).toEqual({ before: 30, after: 39, avoidsTipping: false });
  });

  it("says so when the buffer keeps the whole rest of the day above the floor", () => {
    const live = analyzeLiveSequence({ currentCharge: 50, items });
    expect(live.whatIf).toEqual({ before: 38, after: 47, avoidsTipping: true });
  });

  it("reads what the battery books when a label still waits for review", () => {
    const legacy = items.map((item) => ({ ...item, energyStepV2: null }));
    const live = analyzeLiveSequence({ currentCharge: ledger.currentCharge, items: legacy });
    expect(live.rated).toBe(3);
    expect(live.nextStack?.second.id).toBe("shopping");
  });

  it("stays silent without energy evidence and ignores refused steps", () => {
    const unrated = items.map((item) => ({ ...item, energyStepV2: null, delta: 0 }));
    expect(analyzeLiveSequence({ currentCharge: 50, items: unrated })).toMatchObject({ rated: 0, nextStack: null, whatIf: null });
    const refused = items.map((item) => (item.id === "shopping" ? { ...item, vetoedAt: "2026-11-17T12:05:00Z" } : item));
    const live = analyzeLiveSequence({ currentCharge: 50, items: refused });
    expect(live.openCount).toBe(2);
    expect(live.nextStack?.second.id).toBe("homework");
  });

  it("reports a calm rest of the day as no pinch point", () => {
    const calm = items.filter((item) => item.id !== "shopping" && item.id !== "homework");
    expect(analyzeLiveSequence({ currentCharge: 42, items: calm })).toMatchObject({ nextStack: null, whatIf: null, bridges: 1 });
  });
});

describe("bedtime is never a pinch point", () => {
  it("skips a drain → bedtime stack and keeps a real one", async () => {
    const { analyzeLiveSequence } = await import("./tideSequence");
    const base = { delta: -10, energyStepV2: "drain1" };
    const out = analyzeLiveSequence({
      currentCharge: 60,
      items: [
        { id: "a", label: "Schule", ...base },
        { id: "b", label: "Bett", isBedtime: true, ...base },
      ],
    });
    expect(out.nextStack).toBeNull();
  });
});
