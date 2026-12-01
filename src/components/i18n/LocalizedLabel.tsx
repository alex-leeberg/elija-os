import type { TranslatableEntity } from "@elija-os/core/i18n/localizedContent";
import { useLocalizedContent } from "@/lib/i18n/useLocalizedContent";

/** Shows content in the UI language; German/no translation = unchanged text. */
export function LocalizedLabel({ entity = "activity_concept", id, text, field = "label" }: {
  entity?: TranslatableEntity;
  id: string | null | undefined;
  text: string;
  field?: string;
}) {
  const { tc, tl } = useLocalizedContent();
  const byId = tc(entity, id, text, field);
  // Copies (demo, duplicated routines) carry new ids: fall back to the
  // hash-matched curated wording of exactly this text.
  return <>{byId !== text || field !== "label" ? byId : (tl(text) ?? text)}</>;
}
