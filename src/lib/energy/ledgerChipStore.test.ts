import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearEnergyChips,
  getEnergyChipSnapshot,
  publishEnergyChips,
  resolveEnergyChip,
  subscribeEnergyChips,
} from "./ledgerChipStore";

describe("ledgerChipStore", () => {
  beforeEach(() => clearEnergyChips());

  it("publishes chips keyed by item id", () => {
    publishEnergyChips([{ id: "a", delta: -8, isTippingPoint: true }]);
    const chip = getEnergyChipSnapshot().get("a");
    expect(chip).toEqual({ delta: -8, hasOverride: false, isTippingPoint: true });
  });

  it("skips rows without an id or a finite delta", () => {
    publishEnergyChips([
      { id: "", delta: -5 },
      { id: "b", delta: Number.NaN },
      { id: "c", delta: 4 },
    ]);
    expect([...getEnergyChipSnapshot().keys()]).toEqual(["c"]);
  });

  it("notifies subscribers on publish and clear, and stops after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeEnergyChips(listener);
    publishEnergyChips([{ id: "a", delta: -3 }]);
    clearEnergyChips();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    publishEnergyChips([{ id: "a", delta: -3 }]);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("clearing twice does not notify again", () => {
    const listener = vi.fn();
    subscribeEnergyChips(listener);
    clearEnergyChips();
    expect(listener).not.toHaveBeenCalled();
  });

  it("resolves a chip by the first matching id, ignoring blanks", () => {
    publishEnergyChips([{ id: "planned-1", delta: -12, hasOverride: true }]);
    const chips = getEnergyChipSnapshot();
    expect(resolveEnergyChip(chips, [null, undefined, "planned-1", "row-1"])?.delta).toBe(-12);
    expect(resolveEnergyChip(chips, ["row-1"])).toBeNull();
    expect(resolveEnergyChip(chips, [])).toBeNull();
  });
});
