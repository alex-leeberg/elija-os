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
  // Everyday-activity vocabulary. These are common nouns/verbs that the
  // capitalized-word heuristic would otherwise flag, turning a real demo day
  // into a wall of "{{NAME}}". None of them can identify a person.
  "Aufstehen",
  "Aufwachen",
  "Anziehen",
  "Ausziehen",
  "Abendessen",
  "Abendbrot",
  "Frühstück",
  "Mittagessen",
  "Essen",
  "Trinken",
  "Snack",
  "Schule",
  "Kindergarten",
  "Therapie",
  "Logo",
  "Logopädie",
  "Ergo",
  "Ergotherapie",
  "Physio",
  "Arzt",
  "Hausaufgaben",
  "Lernen",
  "Lesen",
  "Buch",
  "Spielen",
  "Freispiel",
  "Spielplatz",
  "Garten",
  "Draußen",
  "Spaziergang",
  "Einkaufen",
  "Auto",
  "Fahren",
  "Bus",
  "Zug",
  "Rad",
  "Fahrrad",
  "Waschen",
  "Duschen",
  "Baden",
  "Hände",
  "Gesicht",
  "Haare",
  "Zähne",
  "Putzen",
  "Klo",
  "Toilette",
  "Windel",
  "Pyjama",
  "Schlafen",
  "Bett",
  "Ruhe",
  "Pause",
  "Routine",
  "Wage",
  "Waage",
  "Wiegen",
  "Musik",
  "Video",
  "Tablet",
  "Fernsehen",
  "Aktivität",
  "Termin",
  "Wake",
  "Breakfast",
  "Lunch",
  "Dinner",
  "Snacks",
  "School",
  "Therapy",
  "Homework",
  "Play",
  "Playground",
  "Garden",
  "Outside",
  "Walk",
  "Shopping",
  "Car",
  "Bike",
  "Wash",
  "Shower",
  "Bath",
  "Hands",
  "Face",
  "Teeth",
  "Brush",
  "Toilet",
  "Pyjamas",
  "Sleep",
  "Bed",
  "Rest",
  "Break",
  "Routine",
  "Scale",
  "Music",
  "Screen",
  "Activity",
  // Additional everyday vocabulary + non-identifying brand / symbol-set names
  // observed in real plan labels. None of these can identify a person.
  "Pizza",
  "Pool",
  "iPad",
  "Medizin",
  "Nahrung",
  "Sondieren",
  "Fangen",
  "Kuscheln",
  "Kitzeln",
  "Ausflug",
  "Wochenend",
  "Hüpfburg",
  "Geschäft",
  "Kinderzimmer",
  "Kinderwagen",
  "Spielzeit",
  "Familien",
  "Familie",
  "Kleiner",
  "Kleine",
  "Kleines",
  "Minuten",
  "Stunden",
  "Soft",
  "Start",
  "Short",
  "Night",
  "Backen",
  "Besuch",
  "Besuchen",
  "Zeit",
  "Vor",
  "Nach",
  "Metacom",
  "Peppa",
  "Fotos",
  "Foto",
  "Pig",
  "Krankenhaus",
  "Praxis",
]);

/**
 * Public-demo humanization.
 *
 * The scrubber's placeholders (`{{NAME}}`) are correct but read like a
 * software bug on a public marketing surface. Before rows are written into
 * the public demo tenant we swap them for natural, non-identifying strings.
 */
export const DEMO_PLACEHOLDER_REPLACEMENTS: Readonly<Record<string, string>> = Object.freeze({
  "{{NAME}}": "Elija",
  "{{EMAIL}}": "hallo@elija.life",
  "{{PHONE}}": "0170 0000000",
});

export function humanizePlaceholders(input: string | null | undefined): string {
  if (!input) return input ?? "";
  let out = input;
  for (const [placeholder, replacement] of Object.entries(DEMO_PLACEHOLDER_REPLACEMENTS)) {
    out = out.split(placeholder).join(replacement);
  }
  // "Baba & Dido besuchen" → "Elija & Elija besuchen" reads broken; collapse
  // repeated name replacements joined by a connector into one.
  const name = DEMO_PLACEHOLDER_REPLACEMENTS["{{NAME}}"];
  const connector = new RegExp(`${name}(?:\\s*(?:&|\\+|,|/|-|und|and)\\s*${name})+`, "g");
  out = out.replace(connector, name);
  return out.replace(new RegExp(`${name}(\\s+${name})+`, "g"), name);
}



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
    // A safe second word ("Besuch", "Routine", …) is vocabulary, not part of
    // the name — keep it so the demo label still reads naturally.
    if (b && KNOWN_SAFE.has(b)) return `{{NAME}} ${b}`;
    return "{{NAME}}";
  });

  return out;
}
