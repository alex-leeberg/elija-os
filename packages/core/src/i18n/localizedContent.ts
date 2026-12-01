/**
 * localizedContent — which wording of a user-generated or curated text to show.
 *
 * Chain: requested locale > English (pivot, once a third language exists) >
 * the text's own source wording. Never an error, never an empty string while a
 * source exists. Stale translations still display until replaced; manual
 * corrections are never overwritten by automation.
 */

export type TranslationStatus = "auto" | "manual" | "stale";

export type ContentTranslation = {
  locale: string;
  text: string;
  sourceHash: string;
  status: TranslationStatus;
};

export const PIVOT_LOCALE = "en";

/** Stable short hash of the source wording; detects later edits. */
export function sourceHash(text: string): string {
  const s = text.replace(/\s+/g, " ").trim();
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function localeFallbackChain(requested: string, sourceLocale: string): string[] {
  const chain = [requested, PIVOT_LOCALE, sourceLocale];
  return chain.filter((l, i) => l && chain.indexOf(l) === i);
}

export function resolveLocalized(input: {
  source: string;
  sourceLocale: string;
  locale: string;
  translations: readonly ContentTranslation[];
}): { text: string; locale: string; isFallback: boolean } {
  for (const l of localeFallbackChain(input.locale, input.sourceLocale)) {
    if (l === input.sourceLocale) {
      return { text: input.source, locale: l, isFallback: l !== input.locale };
    }
    const hit = input.translations.find((t) => t.locale === l && t.text.trim());
    if (hit) return { text: hit.text, locale: l, isFallback: l !== input.locale };
  }
  return { text: input.source, locale: input.sourceLocale, isFallback: true };
}

/** Should automation (re)write this translation? Manual ones: never. */
export function needsTranslation(existing: ContentTranslation | undefined, currentSource: string): boolean {
  if (!existing) return true;
  if (existing.status === "manual") return false;
  return existing.status === "stale" || existing.sourceHash !== sourceHash(currentSource);
}

/** What kind of text a translation belongs to (`content_translations.entity_type`). */
export type TranslatableEntity =
  | "activity_concept" // entity_id = concept_key
  | "saved_routine"
  | "saved_routine_item"
  | "talk_phrase"
  | "day_template"
  | "bear_announcement";

export type TranslationRow = {
  entity_type: string;
  entity_id: string;
  field: string;
  locale: string;
  text: string;
  source_hash: string;
  status: string;
  family_id: string | null;
};

export type TranslationIndex = ReadonlyMap<string, ContentTranslation[]>;

export const translationKey = (entityType: string, entityId: string, field: string) =>
  `${entityType}:${entityId}:${field}`;

/** Family rows win over canon rows (family_id null) for the same key + locale. */
export function buildTranslationIndex(rows: readonly TranslationRow[]): TranslationIndex {
  const sorted = [...rows].sort((a, b) => Number(a.family_id == null) - Number(b.family_id == null));
  const out = new Map<string, ContentTranslation[]>();
  for (const r of sorted) {
    const status = (["auto", "manual", "stale"].includes(r.status) ? r.status : "auto") as TranslationStatus;
    const k = translationKey(r.entity_type, r.entity_id, r.field);
    const list = out.get(k) ?? [];
    if (list.some((t) => t.locale === r.locale)) continue;
    list.push({ locale: r.locale, text: r.text, sourceHash: r.source_hash, status });
    out.set(k, list);
  }
  return out;
}

/**
 * Display-only last stage after `resolveItemDisplay`: the shown wording
 * (history snapshot included) is translated, never changed in storage.
 * A translation only applies while it still matches the shown source text,
 * so a frozen history label never shows the wording of a newer version.
 */
export function localizeText(input: {
  index: TranslationIndex | null | undefined;
  entityType: TranslatableEntity;
  entityId: string | null | undefined;
  field: string;
  source: string;
  sourceLocale?: string | null;
  locale: string;
}): string {
  const src = input.sourceLocale || "de";
  if (!input.index || !input.entityId || !input.source || input.locale === src) return input.source;
  const list = input.index.get(translationKey(input.entityType, input.entityId, input.field));
  if (!list?.length) return input.source;
  const h = sourceHash(input.source);
  const matching = list.filter((t) => t.sourceHash === h || t.status === "manual");
  return resolveLocalized({ source: input.source, sourceLocale: src, locale: input.locale, translations: matching }).text;
}
