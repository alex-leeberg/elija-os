/**
 * PII scrubber — Layer 1.
 *
 * Freeform strings coming out of a private tenant may accidentally
 * contain the child's / parent's names, an email, or a phone number
 * (e.g. a routine titled "Anruf bei Oma Petra, 0173-…"). We refuse to
 * ship those into the public demo.
 *
 * The scrubber is pure and deterministic:
 *   - `scanText(str)` returns a list of `{kind, value}` findings.
 *   - `scrubText(str)` replaces each finding with a stable placeholder
 *     (`{{NAME}}`, `{{EMAIL}}`, `{{PHONE}}`) so the demo still reads
 *     naturally.
 *
 * The name detector is intentionally heuristic (capitalized-word +
 * optional-capitalized-word). It over-matches on purpose — the demo
 * is supposed to look generic. The known-safe wordlist is small and
 * lives in kernel code so it never diverges between preview UI and
 * the actual export.
 */
export type PiiKind = "name" | "email" | "phone";

export type PiiFinding = {
  kind: PiiKind;
  value: string;
};

/** Substrings that would otherwise trip the capitalized-word name detector. */
const KNOWN_SAFE = new Set<string>([
  "Elija",
  "Ari",
  "Bär",
  "Bear",
  "Der",
  "Die",
  "Das",
  "The",
  "Morgen",
  "Mittag",
  "Nachmittag",
  "Abend",
  "Nacht",
  "Morning",
  "Afternoon",
  "Evening",
  "Night",
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
  "Sonntag",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
]);

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Phone: 7+ digits with optional +, spaces, dashes, parentheses, slashes.
const PHONE_RE = /(?:\+?\d[\d\s\-()\\/]{6,}\d)/g;
// Name: capitalized word (Unicode letters). Two-word chain optional (e.g. "Oma Petra").
const NAME_RE = /\b(\p{Lu}\p{Ll}{2,})(?:\s+(\p{Lu}\p{Ll}{2,}))?\b/gu;

function isLikelyName(first: string, second: string | undefined): boolean {
  if (KNOWN_SAFE.has(first)) return false;
  if (second && KNOWN_SAFE.has(second)) {
    // Second word being safe doesn't rescue an unknown first word.
  }
  return true;
}

export function scanText(input: string | null | undefined): PiiFinding[] {
  if (!input) return [];
  const findings: PiiFinding[] = [];

  for (const match of input.matchAll(EMAIL_RE)) {
    findings.push({ kind: "email", value: match[0] });
  }
  for (const match of input.matchAll(PHONE_RE)) {
    const digits = match[0].replace(/\D/g, "");
    if (digits.length >= 7) findings.push({ kind: "phone", value: match[0] });
  }
  for (const match of input.matchAll(NAME_RE)) {
    if (isLikelyName(match[1], match[2])) {
      findings.push({ kind: "name", value: match[0] });
    }
  }

  return findings;
}

export function scrubText(input: string | null | undefined): string {
  if (!input) return input ?? "";
  let out = input.replace(EMAIL_RE, "{{EMAIL}}");
  out = out.replace(PHONE_RE, (raw) => {
    const digits = raw.replace(/\D/g, "");
    return digits.length >= 7 ? "{{PHONE}}" : raw;
  });
  out = out.replace(NAME_RE, (_full, a: string, b?: string) => {
    if (!isLikelyName(a, b)) return b ? `${a} ${b}` : a;
    return "{{NAME}}";
  });
  return out;
}
