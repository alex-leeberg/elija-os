/**
 * Pure locale rules around translated content (display/search/coverage only).
 */
import { needsTranslation, type ContentTranslation } from "./localizedContent";

const SUPPORTED = ["de", "en"] as const;
const short = (l: string | null | undefined) => (l ?? "").trim().slice(0, 2).toLowerCase();

/** Kid language: own setting if supported, else the parent's, else German. */
export function resolveKidLocale(kidLocale: string | null | undefined, parentLocale: string | null | undefined): string {
  const k = short(kidLocale);
  if ((SUPPORTED as readonly string[]).includes(k)) return k;
  const p = short(parentLocale);
  return (SUPPORTED as readonly string[]).includes(p) ? p : "de";
}

/** System-prompt line so the Bear answers in the reader's language. */
export function replyLanguageInstruction(locale: string | null | undefined): string {
  return short(locale) === "en"
    ? "Always reply in English, even if activity names or notes are German."
    : "Antworte immer auf Deutsch.";
}

const norm = (s: string) =>
  s.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").trim();

/** Search matches the source wording or any of its translations. */
export function matchesBilingual(query: string, source: string, translations: readonly string[] = []): boolean {
  const q = norm(query);
  if (!q) return true;
  return [source, ...translations].some((t) => t && norm(t).includes(q));
}

export type CoverageInput = { source: string; translation?: ContentTranslation };
export type Coverage = { total: number; translated: number; stale: number; missing: number; manual: number };

/** Counts for the founder overview and demo invariants. */
export function translationCoverage(items: readonly CoverageInput[]): Coverage {
  const c: Coverage = { total: 0, translated: 0, stale: 0, missing: 0, manual: 0 };
  for (const it of items) {
    if (!it.source.trim()) continue;
    c.total++;
    if (!it.translation) c.missing++;
    else if (needsTranslation(it.translation, it.source)) c.stale++;
    else {
      c.translated++;
      if (it.translation.status === "manual") c.manual++;
    }
  }
  return c;
}
