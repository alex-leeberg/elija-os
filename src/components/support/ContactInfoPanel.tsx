/**
 * ContactInfoPanel — the CMS "Kontakt" copy (postal address, response time,
 * what we usually help with) rendered below the form.
 *
 * One page, one form: the visitor first sees the field they came to fill in,
 * and the reassurance sits underneath it in the founder-voice panel. Fail-soft
 * — a missing CMS row must never remove the form.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { CmsPageView } from "@/components/cms/CmsPageView";
import type { CmsPagePayload } from "@/lib/cms.types";
import { fetchPublicCmsPage } from "@/server/cms.functions";

export function ContactInfoPanel({
  page: provided,
  className,
}: {
  /** The `/p/kontakt` route already loaded the row — no second fetch there. */
  page?: CmsPagePayload | null;
  className?: string;
}) {
  const { i18n } = useTranslation();
  const fetchPage = useServerFn(fetchPublicCmsPage);
  const locale = i18n.resolvedLanguage === "en" ? "en" : "de";
  const [page, setPage] = useState<CmsPagePayload | null>(provided ?? null);

  useEffect(() => {
    if (provided) {
      setPage(provided);
      return;
    }
    let cancelled = false;
    fetchPage({ data: { slug: "kontakt", locale } })
      .then((row) => {
        if (!cancelled) setPage((row as CmsPagePayload | null) ?? null);
      })
      .catch(() => {
        /* Marketing copy must never break the form. */
      });
    return () => {
      cancelled = true;
    };
  }, [fetchPage, locale, provided]);

  if (!page) return null;

  return (
    <div className={className}>
      <CmsPageView page={page} embedded />
    </div>
  );
}
