import { describe, expect, it } from "vitest";
import { frozenEnergyForPastRows } from "./energyFreeze";

describe("frozenEnergyForPastRows", () => {
  it("freezes the previous value when the default moves", () => {
    expect(frozenEnergyForPastRows(2, -1)).toBe(2);
    expect(frozenEnergyForPastRows(-3, 0)).toBe(-3);
  });

  it("freezes neutral for the FIRST value a concept ever gets", () => {
    expect(frozenEnergyForPastRows(null, 3)).toBe(0);
    expect(frozenEnergyForPastRows(undefined, -2)).toBe(0);
  });

  it("freezes the previous value when the default is cleared", () => {
    expect(frozenEnergyForPastRows(4, null)).toBe(4);
  });

  it("does nothing when the value does not change", () => {
    expect(frozenEnergyForPastRows(2, 2)).toBeNull();
    expect(frozenEnergyForPastRows(null, null)).toBeNull();
    expect(frozenEnergyForPastRows(undefined, null)).toBeNull();
  });
});
