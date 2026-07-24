/**
 * Pure math for two-wheel (whole + fraction) measurement pickers.
 * Extracted verbatim into `@elija-os/core` — no app dependencies.
 */

export type WheelDecomposition = { whole: number; fraction: number };

/** Combine whole + fraction into a single decimal value. */
export function composeMeasurement(
  whole: number,
  fraction: number,
  fractionDivisor: number,
): number {
  if (fractionDivisor <= 0) return whole;
  const micro = Math.round(whole * fractionDivisor) + Math.round(fraction);
  return micro / fractionDivisor;
}

/** Split a decimal value into snapped (whole, fraction) wheel positions. */
export function decomposeMeasurement(
  value: number | null | undefined,
  opts: {
    fractionDivisor: number;
    fractionStep: number;
    fractionMax: number;
    wholeMin: number;
    wholeMax: number;
    defaultWhole?: number;
  },
): WheelDecomposition {
  const midpoint = Math.round((opts.wholeMin + opts.wholeMax) / 2);
  const fallbackWhole = clamp(opts.defaultWhole ?? midpoint, opts.wholeMin, opts.wholeMax);
  if (value == null || !Number.isFinite(value)) {
    return { whole: fallbackWhole, fraction: 0 };
  }
  const total = Math.round(value * opts.fractionDivisor);
  let whole = Math.floor(total / opts.fractionDivisor);
  let fraction = total - whole * opts.fractionDivisor;
  fraction = Math.round(fraction / opts.fractionStep) * opts.fractionStep;
  if (fraction > opts.fractionMax) {
    whole += 1;
    fraction = 0;
  }
  whole = clamp(whole, opts.wholeMin, opts.wholeMax);
  return { whole, fraction };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export function kgToLb(kg: number): number {
  return Math.round(kg * 2.2046226218 * 10) / 10;
}
export function lbToKg(lb: number): number {
  return Math.round((lb / 2.2046226218) * 1000) / 1000;
}
export function cmToIn(cm: number): number {
  return Math.round((cm / 2.54) * 10) / 10;
}
export function inToCm(inches: number): number {
  return Math.round(inches * 2.54 * 10) / 10;
}
