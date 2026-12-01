/**
 * featureToneRules — one voice list for every feature text, wherever it lives.
 *
 * The cheat sheet rules used to be a private array inside the catalog test, so
 * they only ever guarded the copy that ships in code. Section headings, hero
 * lines and photo captions live in the database and could be rewritten from
 * outside through the JSON exchange — untouched by any rule. The list lives
 * here now: the catalog test uses it, and the import checks every incoming
 * string against it before a single row is written.
 */

export type FeatureTonePattern = { pattern: RegExp; label: string };

export const FEATURE_TONE_FORBIDDEN: FeatureTonePattern[] = [
  { pattern: /superkr[aä]fte/i, label: "Superkräfte" },
  { pattern: /superpowers?/i, label: "superpower" },
  { pattern: /\btool\b/i, label: "tool" },
  { pattern: /\bsolution\b/i, label: "solution" },
  { pattern: /ganzheitlich/i, label: "ganzheitlich" },
  { pattern: /\bholistic\b/i, label: "holistic" },
  { pattern: /\bplatform\b/i, label: "platform" },
  { pattern: /ki-gestützt/i, label: "KI-gestützt" },
  { pattern: /ai-powered/i, label: "AI-powered" },
];

export type FeatureToneViolation = { where: string; word: string };

/**
 * Study links explain provenance without promising an outcome. Public copy may
 * say "the research behind it", but never frame one paper as proof or a cure.
 */
export const STUDY_CONTEXT_TONE = {
  de: "Die Forschung dahinter",
  en: "The research behind it",
} as const;

export const STUDY_CONTEXT_FORBIDDEN: FeatureTonePattern[] = [
  { pattern: /wissenschaftlich bewiesen/i, label: "wissenschaftlich bewiesen" },
  { pattern: /garantierte wirkung/i, label: "garantierte Wirkung" },
  { pattern: /scientifically proven/i, label: "scientifically proven" },
  { pattern: /guaranteed results?/i, label: "guaranteed result" },
];

export function findStudyContextViolation(text: string): FeatureToneViolation | null {
  for (const rule of STUDY_CONTEXT_FORBIDDEN) {
    if (rule.pattern.test(text)) return { where: "study-context", word: rule.label };
  }
  return null;
}

/** First forbidden word in one string, or `null` when the text is clean. */
export function findToneViolation(text: string | null | undefined, where: string): FeatureToneViolation | null {
  const value = text ?? "";
  if (value.length === 0) return null;
  for (const rule of FEATURE_TONE_FORBIDDEN) {
    if (rule.pattern.test(value)) return { where, word: rule.label };
  }
  return null;
}

/** Every violation in a labelled bundle of texts, in the order given. */
export function collectToneViolations(entries: Array<[string, string | null | undefined]>): FeatureToneViolation[] {
  return entries.flatMap(([where, text]) => {
    const hit = findToneViolation(text, where);
    return hit ? [hit] : [];
  });
}

/**
 * Everything the JSON exchange may rewrite, flattened into labelled texts:
 * hero, section eyebrow/headline/body, card copy and photo captions — both
 * languages. The label is what the founder sees in the refusal, so it names
 * the place, not the column.
 */
export function featurePageToneEntries(document: {
  locales: Record<string, {
    hero: { headline: string; subheadline: string };
    sections: Array<{ slotKey: string; eyebrow: string; headline: string; bodyMd: string }>;
    features: Array<{ slug: string; headline: string; subheadline: string; bodyMd: string }>;
    media: Array<{ pageSlug: string; path: string; caption: string }>;
  }>;
}): Array<[string, string]> {
  const entries: Array<[string, string]> = [];
  for (const [locale, doc] of Object.entries(document.locales)) {
    entries.push([`${locale} · hero`, doc.hero.headline], [`${locale} · hero`, doc.hero.subheadline]);
    for (const section of doc.sections) {
      entries.push(
        [`${locale} · ${section.slotKey}`, section.eyebrow],
        [`${locale} · ${section.slotKey}`, section.headline],
        [`${locale} · ${section.slotKey}`, section.bodyMd],
      );
    }
    for (const feature of doc.features) {
      entries.push(
        [`${locale} · ${feature.slug}`, feature.headline],
        [`${locale} · ${feature.slug}`, feature.subheadline],
        [`${locale} · ${feature.slug}`, feature.bodyMd],
      );
    }
    for (const media of doc.media) {
      entries.push([`${locale} · ${media.pageSlug}/${media.path}`, media.caption]);
    }
  }
  return entries;
}

/** Throws `feature-page-tone-violation:<place>:<word>` on the first hit. */
export function assertFeaturePageTone(document: Parameters<typeof featurePageToneEntries>[0]): void {
  const violations = collectToneViolations(featurePageToneEntries(document));
  const first = violations[0];
  if (first) throw new Error(`feature-page-tone-violation:${first.where}:${first.word}`);
}

/* ---------------------------------------------------------------------------
 * Founder's Hub intros
 *
 * The hub intro is the founder's spoken voice, not catalog copy: three or four
 * short sentences, no nesting, no feature vocabulary, and never a card's own
 * wording repeated. These rules are checked for the shipped catalog, for the
 * sync, and for every incoming JSON import.
 * ------------------------------------------------------------------------- */

export const HUB_INTRO_MAX_SENTENCES = 4;
export const HUB_INTRO_MAX_SENTENCE_CHARS = 150;

/** Sub-clause markers: a comma followed by one of these reads as nesting. */
const HUB_INTRO_NESTING = [
  /,\s*(weil|damit|obwohl|sodass|wodurch|während|wohingegen|insofern)\b/i,
  /\b(whereas|whilst|thereby|insofar)\b/i,
];

export function splitHubIntroSentences(text: string): string[] {
  return (text ?? "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/**
 * Structure of one intro text. Returns a reason label, or `null` when the text
 * reads the way the founder speaks.
 */
export function findHubIntroStructureProblem(text: string): string | null {
  const sentences = splitHubIntroSentences(text);
  if (sentences.length === 0) return "empty";
  if (sentences.length > HUB_INTRO_MAX_SENTENCES) return "too-many-sentences";
  if (sentences.some((sentence) => sentence.length > HUB_INTRO_MAX_SENTENCE_CHARS)) return "sentence-too-long";
  if (HUB_INTRO_NESTING.some((pattern) => pattern.test(text))) return "nested-sentence";
  return null;
}

export type HubIntroCheckInput = {
  hubSlug: string;
  locale: string;
  previewLine: string;
  bodyMd: string;
};

/**
 * Throws `hub-intro-violation:<place>:<reason>` on the first problem — the
 * founder sees the screen and the reason, never a column name.
 */
export function assertHubIntroTone(rows: readonly HubIntroCheckInput[]): void {
  for (const row of rows) {
    const where = `${row.locale} · ${row.hubSlug}`;
    const forbidden = collectToneViolations([
      [where, row.previewLine],
      [where, row.bodyMd],
    ])[0];
    if (forbidden) throw new Error(`hub-intro-violation:${where}:${forbidden.word}`);

    const preview = splitHubIntroSentences(row.previewLine);
    if (preview.length === 0 || preview.length > 2) throw new Error(`hub-intro-violation:${where}:preview-length`);

    const problem = findHubIntroStructureProblem(row.bodyMd);
    if (problem) throw new Error(`hub-intro-violation:${where}:${problem}`);
  }
}
