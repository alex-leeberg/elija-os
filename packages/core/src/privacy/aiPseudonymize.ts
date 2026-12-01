/**
 * AI egress pseudonymizer — pure.
 *
 * Before any payload leaves our server towards an AI model, known personal
 * names are swapped for stable placeholders and phone numbers / e-mails /
 * street addresses are masked. The model's answer gets the real names put
 * back locally. The AI never learns who the child is.
 */

export type PseudonymEntry = { real: string; token: string };
export type PseudonymMap = { entries: PseudonymEntry[] };

export type PseudonymInput = {
  /** Child display names (first + full). Mapped to `{{child}}` / `{{child_2}}`. */
  childNames?: ReadonlyArray<string | null | undefined>;
  /** Other people (caregivers, contacts). Mapped to `{{person_N}}`. */
  personNames?: ReadonlyArray<string | null | undefined>;
  /** Family-protected words (nicknames, school, therapist). Matched whole → `{{term_N}}`. */
  protectedTerms?: ReadonlyArray<string | null | undefined>;
};

/** Role words that do not identify anyone and carry meaning for the model. */
const GENERIC = new Set(
  ["mama", "papa", "mami", "papi", "oma", "opa", "mutter", "vater", "mom", "dad", "mum", "kind", "child", "bär", "bear", "eltern", "parent"],
);

function nameVariants(raw: string): string[] {
  const clean = raw.replace(/\s+/g, " ").trim();
  if (!clean || clean.includes("@")) return [];
  const parts = clean.split(" ").filter((p) => p.length >= 2 && /\p{L}/u.test(p));
  const out = new Set<string>();
  if (parts.length > 1) out.add(parts.join(" "));
  for (const p of parts) if (p.length >= 3 && !GENERIC.has(p.toLowerCase())) out.add(p);
  return [...out];
}

export function buildPseudonymMap(input: PseudonymInput): PseudonymMap {
  const seen = new Map<string, string>();
  const entries: PseudonymEntry[] = [];
  const add = (names: ReadonlyArray<string | null | undefined> | undefined, prefix: string) => {
    let n = 0;
    for (const raw of names ?? []) {
      if (!raw) continue;
      const variants = nameVariants(raw);
      if (!variants.length) continue;
      const fresh = variants.filter((v) => !seen.has(v.toLowerCase()));
      if (!fresh.length) continue;
      n += 1;
      const token = n === 1 && prefix === "child" ? "{{child}}" : `{{${prefix}_${n}}}`;
      for (const v of fresh) {
        seen.set(v.toLowerCase(), token);
        entries.push({ real: v, token });
      }
    }
  };
  add(input.childNames, "child");
  add(input.personNames, "person");
  let t = 0;
  for (const raw of input.protectedTerms ?? []) {
    const clean = raw?.replace(/\s+/g, " ").trim();
    if (!clean || clean.length < 2 || seen.has(clean.toLowerCase())) continue;
    t += 1;
    const token = `{{term_${t}}}`;
    seen.set(clean.toLowerCase(), token);
    entries.push({ real: clean, token });
  }
  // Longest first so "Ari Muster" wins over "Ari".
  entries.sort((a, b) => b.real.length - a.real.length);
  return { entries };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const EMAIL_RE = /[\p{L}0-9._%+-]+@[\p{L}0-9.-]+\.[\p{L}]{2,}/giu;
const PHONE_RE = /(?<![\d.:-])\+?\d[\d\s\-()/]{6,}\d(?![\d.:])/g;
// German-style street address: "Hauptstraße 5", "Am Markt 12a", optional "12345 Berlin".
const STREET_RE =
  /\b[\p{Lu}][\p{L}.-]*(?:straße|strasse|str\.|weg|allee|platz|gasse|ring|damm|ufer|chaussee)\s+\d{1,4}\s?[a-z]?\b(?:,?\s*\d{5}\s+[\p{Lu}][\p{L}-]+)?/gu;
const ZIP_CITY_RE = /\b\d{5}\s+[\p{Lu}][\p{L}-]{2,}\b/gu;

function countDigits(s: string) {
  return s.replace(/\D/g, "").length;
}

/** Masks contact data that must never reach the model. */
const BIRTH_RE =
  /\b(geb\.?|geboren(?:\s+am)?|Geburtsdatum:?|DOB:?|born(?:\s+on)?)\s*\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/giu;
const IBAN_RE = /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,4})?\b/g;
const KVNR_RE = /\b[A-Z]\d{9}\b/g;
const CASE_ID_RE =
  /\b(Pat\.?-?Nr\.?|Patienten-?(?:ID|Nr\.?|nummer)|Fall-?(?:Nr\.?|nummer)|Az\.?|Aktenzeichen|Versicherten-?(?:Nr\.?|nummer))\s*:?\s*[A-Z0-9][A-Z0-9/.-]{3,}/giu;

/** Document identifiers: birth date (only with context word), IBAN, insurance number, case IDs. */
export function maskDocumentIds(text: string): string {
  return text
    .replace(BIRTH_RE, (_m, w: string) => `${w} [DATUM_GEBURT]`)
    .replace(IBAN_RE, "[KONTO]")
    .replace(CASE_ID_RE, (_m, w: string) => `${w} [ID]`)
    .replace(KVNR_RE, "[ID]");
}

export function maskContactData(text: string): string {
  return maskDocumentIds(text)
    .replace(EMAIL_RE, "[EMAIL]")
    .replace(STREET_RE, "[ORT]")
    .replace(ZIP_CITY_RE, "[ORT]")
    .replace(PHONE_RE, (m) => {
      const d = countDigits(m);
      // Dates/times/ISO stamps are protected by the lookarounds; require phone length.
      if (d < 8 || d > 15) return m;
      if (/^\d{4}-\d{2}-\d{2}/.test(m.trim())) return m;
      return "[NUMMER]";
    });
}

export function pseudonymize(text: string, map: PseudonymMap): string {
  if (!text) return text;
  let out = text;
  for (const { real, token } of map.entries) {
    // Unicode word boundary + optional German genitive "s" / English "'s".
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(real)}(?:(['’]s)|s)?(?![\\p{L}\\p{N}])`, "giu");
    out = out.replace(re, (_m, apos: string | undefined) => (apos ? `${token}${apos}` : _m.length > real.length ? `${token}s` : token));
  }
  return maskContactData(out);
}

export function restore(text: string, map: PseudonymMap): string {
  if (!text || !text.includes("{{")) return text;
  const primary = new Map<string, string>();
  // Entries are sorted longest first → first seen per token is the fullest form; prefer the first name (shortest) for natural replies.
  for (const { real, token } of map.entries) {
    const cur = primary.get(token);
    if (!cur || (!real.includes(" ") && (cur.includes(" ") || real.length < cur.length))) primary.set(token, real);
  }
  return text.replace(/\{\{\s*(child(?:_\d+)?|person_\d+)\s*\}\}/gi, (m, key: string) => primary.get(`{{${key.toLowerCase()}}}`) ?? m);
}

/** Strings that are binary payloads (images, audio) are passed through untouched. */
function isOpaque(s: string): boolean {
  if (s.startsWith("data:")) return true;
  return s.length > 2000 && !/\s/.test(s.slice(0, 2000));
}

const SKIP_KEYS = new Set(["model", "role", "type", "tool_choice", "id", "tool_call_id", "url", "image_url", "response_format", "modalities"]);

export function pseudonymizeDeep<T>(value: T, map: PseudonymMap, key?: string): T {
  if (typeof value === "string") {
    if (key && SKIP_KEYS.has(key)) return value;
    if (isOpaque(value)) return value;
    return pseudonymize(value, map) as unknown as T;
  }
  if (Array.isArray(value)) return value.map((v) => pseudonymizeDeep(v, map)) as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      // Tool schemas describe structure, not people — keep them intact.
      out[k] = k === "parameters" || k === "json_schema" ? v : pseudonymizeDeep(v, map, k);
    }
    return out as T;
  }
  return value;
}

export function restoreDeep<T>(value: T, map: PseudonymMap): T {
  if (typeof value === "string") return (isOpaque(value) ? value : restore(value, map)) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => restoreDeep(v, map)) as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = restoreDeep(v, map);
    return out as T;
  }
  return value;
}

/** Common capitalised words that are not names (DE nouns / sentence words). */
const NOT_NAMES = new Set(
  ("ich du er sie es frau herr dr mrs mr ms wir ihr mein meine dein deine sein seine unser unsere der die das den dem des ein eine einer "
  + "und oder aber wenn dann bitte immer nie nicht kein keine er sie kind kinder tag tage morgen abend woche plan "
  + "pause schule kita arzt ärztin therapie therapeutin essen schlaf energie routine aktivität aktivitäten "
  + "bär bear the a an and or if when always never please you your he she they we i my our this that").split(" "),
);

/**
 * Words in free text (e.g. the AI core directive) that look like personal
 * names but are not yet protected. Heuristic: capitalised word NOT at the
 * start of a sentence, not a known stop word, not already in the map.
 * Returns unique candidates in order of appearance, max 10.
 */
export function findUnprotectedNameCandidates(text: string, map: PseudonymMap): string[] {
  const known = new Set(map.entries.map((e) => e.real.toLowerCase()));
  const out: string[] = [];
  const re = /(^|[.!?:\n]\s*|\s)([\p{Lu}][\p{Ll}]+(?:-[\p{L}]+)?)/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const sep = m[1] ?? "";
    const word = m[2]!;
    const sentenceStart = m.index === 0 || /[.!?:\n]/.test(sep);
    if (sentenceStart) continue;
    const low = word.toLowerCase();
    if (word.length < 3 || NOT_NAMES.has(low) || GENERIC.has(low) || known.has(low)) continue;
    if (/(ung|heit|keit|schaft|tion|zeit|mittel|plan|tag)$/.test(low)) continue;
    if (!out.some((w) => w.toLowerCase() === low)) out.push(word);
    if (out.length >= 10) break;
  }
  return out;
}

export type ShieldCounts = { names: number; contacts: number };

const NAME_TOKEN_RE = /\{\{\s*(?:child(?:_\d+)?|person_\d+|term_\d+)\s*\}\}/gi;
const MASK_TOKEN_RE = /\[(?:NUMMER|EMAIL|ORT|ID|KONTO|DATUM_GEBURT)\]/g;

/** How many placeholders the shield added (after minus before). Numbers only — never content. */
export function countShieldReplacements(before: string, after: string): ShieldCounts {
  const n = (s: string, re: RegExp) => (s.match(re) ?? []).length;
  return {
    names: Math.max(0, n(after, NAME_TOKEN_RE) - n(before, NAME_TOKEN_RE)),
    contacts: Math.max(0, n(after, MASK_TOKEN_RE) - n(before, MASK_TOKEN_RE)),
  };
}
