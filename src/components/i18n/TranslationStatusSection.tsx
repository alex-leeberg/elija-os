/** Founder overview: translated / outdated / missing activity names per family. */
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { translationStatusFn } from "@/lib/i18n/contentTranslations.functions";

export function TranslationStatusSection() {
  const { t } = useTranslation(["settings"]);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["translation-status"],
    queryFn: () => translationStatusFn(),
    staleTime: 60_000,
  });
  if (isLoading) return <p className="text-base text-slate-700">{t("settings:translationStatus.loading")}</p>;
  if (isError || !data) return <p className="text-base text-slate-700">{t("settings:translationStatus.error")}</p>;
  const rows = data.families.filter((f) => f.total > 0).sort((a, b) => b.missing + b.stale - (a.missing + a.stale));
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((f) => (
        <li key={f.familyId} className="rounded-xl border border-slate-200 bg-white/70 px-4 py-3">
          <p className="truncate text-base font-semibold text-slate-900">{f.name}</p>
          <p className="text-base text-slate-700">
            {t("settings:translationStatus.counts", { translated: f.translated, total: f.total, stale: f.stale, missing: f.missing })}
          </p>
        </li>
      ))}
    </ul>
  );
}
