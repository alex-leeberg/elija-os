/**
 * bowel — the three toilet tiles ("Pipi", "Kaka", "beides") as stored values.
 *
 * The tiles send a step 1..3; the row keeps a stable language-free key in
 * `value_text` plus the step in `value_numeric`, so the label is translated at
 * display time and every tap is its own entry (toilet happens many times a day).
 */
export const BOWEL_KEYS = ["pee", "poop", "both"] as const;
export type BowelKey = (typeof BOWEL_KEYS)[number];

export function bowelStepToKey(step: number | null | undefined): BowelKey | null {
  if (step == null || !Number.isInteger(step)) return null;
  return BOWEL_KEYS[step - 1] ?? null;
}

export function bowelKeyToStep(key: string | null | undefined): 1 | 2 | 3 | null {
  const index = BOWEL_KEYS.indexOf((key ?? "") as BowelKey);
  return index < 0 ? null : ((index + 1) as 1 | 2 | 3);
}

/** Toilet answers never toggle: a second tap is a second visit, not an undo. */
export function bowelAlwaysInserts(): true {
  return true;
}
