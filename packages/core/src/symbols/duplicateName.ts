/**
 * duplicateName.ts — naming rule for a duplicated activity.
 *
 * Parents build variants of an activity all the time ("Baba & Dido besuchen"
 * → "Oma & Opa besuchen"). The copy therefore needs a name that is
 *
 *   - obviously a copy, but still short enough for a kid card,
 *   - alphabetically next to the original (no "Kopie von …" prefix),
 *   - free of collisions, because the label is what parents scan by.
 *
 * Rule: same base name + space + next free number, starting at 2. A name that
 * already ends in a number keeps counting instead of stacking suffixes.
 */

/** Splits "Zähne putzen 3" into { base: "Zähne putzen", n: 3 }. */
export function splitNumberedLabel(label: string): { base: string; n: number | null } {
  const trimmed = (label ?? "").trim().replace(/\s+/g, " ");
  const match = /^(.*\S)\s+(\d{1,4})$/.exec(trimmed);
  if (!match) return { base: trimmed, n: null };
  return { base: match[1]!, n: Number(match[2]) };
}

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Next free duplicate label for `label` given the labels already in use.
 * Counting always starts at 2 and never reuses a taken name.
 */
export function nextDuplicateLabel(label: string, taken: Iterable<string> = []): string {
  const used = new Set<string>();
  for (const item of taken) used.add(normalize(String(item)));
  const { base } = splitNumberedLabel(label);
  const stem = base || "Aktivität";
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${stem} ${n}`;
    if (!used.has(normalize(candidate))) return candidate;
  }
  return `${stem} ${Date.now()}`;
}

/**
 * "Diesen Namen gibt es bereits" — a pure hint, never a blocker. Two
 * activities MAY share a label (families do it while reworking a vocabulary),
 * but the child cannot tell two identical cards apart, so we say so.
 */
export function duplicateLabelWarning(label: string, otherLabels: Iterable<string> = []): boolean {
  const candidate = normalize(String(label ?? ""));
  if (!candidate) return false;
  for (const other of otherLabels) {
    if (normalize(String(other)) === candidate) return true;
  }
  return false;
}
