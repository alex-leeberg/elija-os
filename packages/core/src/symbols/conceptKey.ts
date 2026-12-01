/**
 * conceptKey.ts — the technical activity key is DERIVED, never typed.
 *
 * Parents describe an activity in their own language ("Zähne putzen"); the
 * stable machine key is generated from that label. Keeping this pure means the
 * editor can drop the "Schlüssel" input without changing any server contract.
 */

const UMLAUTS: Record<string, string> = {
  ä: "ae",
  ö: "oe",
  ü: "ue",
  ß: "ss",
  å: "a",
  á: "a",
  à: "a",
  â: "a",
  é: "e",
  è: "e",
  ê: "e",
  í: "i",
  ì: "i",
  ó: "o",
  ò: "o",
  ô: "o",
  ú: "u",
  ù: "u",
  ñ: "n",
  ç: "c",
};

/** Lowercase kebab key, ASCII-only, collapsed separators, max 48 chars. */
export function slugifyConceptLabel(label: string): string {
  const lowered = (label ?? "").toLowerCase();
  let mapped = "";
  for (const char of lowered) mapped += UMLAUTS[char] ?? char;
  const slug = mapped
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/^-+|-+$/g, "");
  return slug;
}

/**
 * Collision-safe key. Empty labels fall back to `activity`, duplicates get a
 * numeric suffix (`zaehne-putzen-2`). `taken` is compared case-insensitively.
 */
export function uniqueConceptKey(label: string, taken: Iterable<string> = []): string {
  const base = slugifyConceptLabel(label) || "activity";
  const used = new Set<string>();
  for (const key of taken) used.add(String(key).toLowerCase());
  if (!used.has(base)) return base;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${base}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${base}-${Date.now()}`;
}
