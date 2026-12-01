/**
 * numericInput — shared parse/clamp logic for numeric fields, so the mobile
 * wheel picker and the desktop typed input validate identically.
 */

export type NumericInputRules = {
  min?: number;
  max?: number;
  /** Wheel/arrow step. Typed entry is NOT snapped to the step. */
  step?: number;
  /** Allow decimals (e.g. weight 14.6). Defaults to true. */
  decimals?: boolean;
};

/**
 * Parse a raw typed string into a committed number.
 * Returns `null` for empty input (a cleared field), `undefined` when the
 * string is not a number at all (caller should revert to the previous value).
 */
export function parseNumericInput(
  raw: string,
  rules: NumericInputRules = {},
): number | null | undefined {
  const trimmed = raw.trim().replace(",", ".");
  if (trimmed === "") return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return undefined;
  return clampNumeric(rules.decimals === false ? Math.round(n) : n, rules);
}

export function clampNumeric(n: number, rules: NumericInputRules = {}): number {
  let out = n;
  if (typeof rules.min === "number") out = Math.max(rules.min, out);
  if (typeof rules.max === "number") out = Math.min(rules.max, out);
  // Avoid float dust from user-typed decimals.
  return Math.round(out * 1000) / 1000;
}

/** Arrow-key / stepper movement, clamped to the rules. */
export function stepNumeric(
  current: number | null | undefined,
  direction: 1 | -1,
  rules: NumericInputRules = {},
): number {
  const step = rules.step && rules.step > 0 ? rules.step : 1;
  const base = typeof current === "number" && Number.isFinite(current) ? current : (rules.min ?? 0);
  return clampNumeric(base + direction * step, rules);
}

/** "HH:MM" guard used by the desktop time path. */
export function parseTimeInput(raw: string): string | null | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const m = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return undefined;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
