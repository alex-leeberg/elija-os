import { scienceCoverShareUrl } from "@elija-os/core/images/storagePath";

import type { CmsGalleryFeature } from "@/lib/cms.types";

type StudyRow = {
  slug: string;
  title: string | null;
  why_title: string | null;
  journal: string | null;
  year: number | null;
  locale: string | null;
  cover_image_path: string | null;
};

type LinkedStudy = CmsGalleryFeature["linkedStudies"][number];

export function resolveLinkedStudies(
  studySlugs: string[],
  rows: StudyRow[],
  locale: "de" | "en",
  origin: string,
): Map<string, LinkedStudy> {
  const bySlug = new Map<string, LinkedStudy>();
  for (const slug of studySlugs) {
    const matches = rows.filter((row) => row.slug === slug);
    const row = matches.find((item) => item.locale === locale) ?? matches.find((item) => item.locale === "de");
    if (!row) continue;
    bySlug.set(slug, {
      studySlug: row.slug,
      title: row.title ?? "",
      whyTitle: row.why_title ?? null,
      journal: row.journal ?? null,
      year: row.year ?? null,
      coverUrl: row.cover_image_path ? scienceCoverShareUrl(row.cover_image_path, origin) : null,
      contentLocale: row.locale === "en" ? "en" : "de",
    });
  }
  return bySlug;
}