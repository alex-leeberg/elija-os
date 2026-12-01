/**
 * Which saved texts should trigger a background translation. Pure.
 * Only texts that `needsTranslation` (missing, outdated, stale — never manual)
 * and are not already in the target language.
 */
import {
  needsTranslation,
  translationKey,
  type TranslationIndex,
} from "./localizedContent";

export type TriggerItem = {
  entityType: string;
  entityId: string;
  field: string;
  text: string;
  sourceLocale?: string;
};

export function selectTranslationTodo<T extends TriggerItem>(
  items: readonly T[],
  index: TranslationIndex | null | undefined,
  targetLocale: string,
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const it of items) {
    if (!it.entityId || !it.text?.trim()) continue;
    if ((it.sourceLocale ?? "de").slice(0, 2) === targetLocale) continue;
    const k = translationKey(it.entityType, it.entityId, it.field);
    if (seen.has(k)) continue;
    seen.add(k);
    const hit = index?.get(k)?.find((t) => t.locale === targetLocale);
    if (needsTranslation(hit, it.text)) out.push(it);
  }
  return out;
}
