import { describe, expect, it } from "vitest";

import {
  cmToIn,
  composeMeasurement,
  decomposeMeasurement,
  inToCm,
  kgToLb,
  lbToKg,
} from "./wheelMath";

describe("composeMeasurement", () => {
  it("composes weight in kg + grams without float drift", () => {
    expect(composeMeasurement(19, 750, 1000)).toBe(19.75);
    expect(composeMeasurement(0, 10, 1000)).toBe(0.01);
    expect(composeMeasurement(100, 0, 1000)).toBe(100);
  });

  it("composes height in cm + mm (tenths)", () => {
    expect(composeMeasurement(82, 4, 10)).toBe(82.4);
    expect(composeMeasurement(120, 0, 10)).toBe(120);
  });

  it("returns whole when divisor is zero", () => {
    expect(composeMeasurement(5, 0, 0)).toBe(5);
  });
});

describe("decomposeMeasurement (weight kg/g)", () => {
  const opts = {
    fractionDivisor: 1000,
    fractionStep: 10,
    fractionMax: 990,
    wholeMin: 0,
    wholeMax: 100,
    defaultWhole: 10,
  };

  it("round-trips 19.75 kg → (19, 750) → 19.75", () => {
    const d = decomposeMeasurement(19.75, opts);
    expect(d).toEqual({ whole: 19, fraction: 750 });
    expect(composeMeasurement(d.whole, d.fraction, 1000)).toBe(19.75);
  });

  it("snaps non-aligned grams to nearest 10g step", () => {
    const d = decomposeMeasurement(19.753, opts);
    expect(d.fraction % 10).toBe(0);
  });

  it("rolls over to next kg when fraction exceeds max", () => {
    const d = decomposeMeasurement(19.999, opts);
    expect(d).toEqual({ whole: 20, fraction: 0 });
  });

  it("clamps to whole bounds", () => {
    expect(decomposeMeasurement(-5, opts).whole).toBe(0);
    expect(decomposeMeasurement(500, opts).whole).toBe(100);
  });

  it("falls back to default when value is null", () => {
    expect(decomposeMeasurement(null, opts)).toEqual({ whole: 10, fraction: 0 });
    expect(decomposeMeasurement(undefined, opts)).toEqual({ whole: 10, fraction: 0 });
  });

  it("seeds wheels from a last recorded weight of 18.820 kg", () => {
    const d = decomposeMeasurement(18.82, opts);
    expect(d).toEqual({ whole: 18, fraction: 820 });
    expect(composeMeasurement(d.whole, d.fraction, 1000)).toBe(18.82);
  });
});

describe("decomposeMeasurement (height cm/mm)", () => {
  const opts = {
    fractionDivisor: 10,
    fractionStep: 1,
    fractionMax: 9,
    wholeMin: 30,
    wholeMax: 220,
    defaultWhole: 80,
  };

  it("round-trips 82.4 cm → (82, 4) → 82.4", () => {
    const d = decomposeMeasurement(82.4, opts);
    expect(d).toEqual({ whole: 82, fraction: 4 });
    expect(composeMeasurement(d.whole, d.fraction, 10)).toBe(82.4);
  });
});

describe("unit conversion", () => {
  it("kg ↔ lb round-trips approximately", () => {
    const kg = 19.75;
    const lb = kgToLb(kg);
    expect(Math.abs(lbToKg(lb) - kg)).toBeLessThan(0.05);
  });

  it("cm ↔ in round-trips approximately", () => {
    const cm = 82.4;
    const inches = cmToIn(cm);
    expect(Math.abs(inToCm(inches) - cm)).toBeLessThan(0.2);
  });
});
