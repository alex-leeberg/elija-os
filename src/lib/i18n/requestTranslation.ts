/**
 * Fire-and-forget: ask the background translator (TranslationSweep, which
 * knows the family) to translate texts that were just saved. Never throws,
 * never awaits — saving can never fail because of translation.
 */
import type { TriggerItem } from "@elija-os/core/i18n/translationTrigger";

export const TRANSLATE_EVENT = "elija:content-saved";

export function requestContentTranslation(items: TriggerItem[] = []) {
  try {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent<TriggerItem[]>(TRANSLATE_EVENT, { detail: items }));
  } catch {
    /* never affects saving */
  }
}
