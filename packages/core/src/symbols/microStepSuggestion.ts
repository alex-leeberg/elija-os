/**
 * microStepSuggestion — pure parsing/cleaning of an AI proposal for micro-steps.
 *
 * The model is asked for a plain list. Everything a model likes to add on top
 * (numbering, bullets, quotes, a chatty intro, duplicates, thirty steps) is
 * removed HERE, so the drawer only ever shows a short, child-sized list the
 * parent can edit before anything is written.
 */

export const MICRO_STEP_SUGGESTION_MIN = 3;
export const MICRO_STEP_SUGGESTION_MAX = 6;
const MAX_LABEL_CHARS = 60;

/** Strip numbering, bullets, quotes and trailing punctuation from one line. */
export function cleanSuggestionLine(raw: string): string {
  return raw
    .replace(/^\s*[-*•–]+\s*/, "")
    .replace(/^\s*\d+\s*[.)\]:-]\s*/, "")
    .replace(/^["'„“»]+/, "")
    .replace(/["'“”«»]+\s*$/, "")
    .replace(/\s+/g, " ")
    .replace(/[.;,]+$/, "")
    .trim();
}

/**
 * Turn raw model output into at most six usable step labels. Fewer than the
 * minimum is fine — the parent can add more by hand; an empty list means the
 * proposal failed and the UI says so instead of writing nonsense.
 */
export function parseMicroStepSuggestions(text: unknown): string[] {
  if (typeof text !== "string") return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const cleaned = cleanSuggestionLine(line);
    if (!cleaned) continue;
    // A chatty sentence is never a step: steps are short.
    if (cleaned.length > MAX_LABEL_CHARS) continue;
    const key = cleaned.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= MICRO_STEP_SUGGESTION_MAX) break;
  }
  return out;
}
