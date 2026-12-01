/**
 * Display hook: translate user/curated content into the current UI language.
 * German (or a missing translation) returns the source text unchanged, so the
 * app looks exactly as before. Presentation only — never write the result back.
 */
import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { supabase } from "@/integrations/supabase/client";
import {
  buildTranslationIndex,
  localizeText,
  sourceHash,
  type TranslatableEntity,
  type TranslationRow,
} from "@elija-os/core/i18n/localizedContent";
import { listContentTranslationsFn } from "./contentTranslations.functions";

export function useLocalizedContent() {
  const { i18n } = useTranslation();
  const locale = (i18n.resolvedLanguage || i18n.language || "de").slice(0, 2);
  const { data } = useQuery({
    queryKey: ["content-translations", locale],
    enabled: locale !== "de",
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return [] as TranslationRow[];
      const res = await listContentTranslationsFn({ data: { locale } });
      return res.rows as TranslationRow[];
    },
  });
  const index = useMemo(() => (data?.length ? buildTranslationIndex(data) : null), [data]);
  const tc = useCallback(
    (entityType: TranslatableEntity, entityId: string | null | undefined, source: string, field = "label") =>
      localizeText({ index, entityType, entityId, field, source, locale }),
    [index, locale],
  );
  /** Label-only lookup (announcements): matches by source hash, so a renamed
      activity never borrows the wording of an older name. */
  const byHash = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of data ?? []) {
      if (r.field !== "label" || r.locale !== locale) continue;
      if (!["activity_concept", "saved_routine", "saved_routine_item"].includes(r.entity_type)) continue;
      if (!m.has(r.source_hash) || r.family_id != null) m.set(r.source_hash, r.text);
    }
    return m;
  }, [data, locale]);
  const tl = useCallback(
    (source: string | null | undefined): string | null =>
      source == null ? null : locale === "de" ? source : (byHash.get(sourceHash(source)) ?? source),
    [byHash, locale],
  );
  return { tc, tl, locale };
}
