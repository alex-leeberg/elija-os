/**
 * useOnboardingCopy — CMS copy for one funnel screen, with i18n as the floor.
 *
 * The guided setup used to be i18n-only, so a single clumsy sentence needed a
 * deploy. Every screen now names a CMS row (`onboarding-<screen>`); whatever the
 * row does not provide keeps rendering the shipped translation, so a missing or
 * half-filled row can never blank a screen.
 */
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import type { CmsPagePayload } from "@/lib/cms.types";
import { fetchPublicCmsPage } from "@/server/cms.functions";
import {
  onboardingCopySlug,
  type OnboardingCopyScreen,
} from "@elija-os/core/onboarding/onboardingCopySlug";

export type OnboardingCopy = {
  /** CMS slug of this screen — what the founder's pencil opens. */
  slug: string;
  locale: "de" | "en";
  /** True when the CMS row exists (pencil vs. plus in the founder bar). */
  exists: boolean;
  /** Headline, lead and bear line — CMS first, i18n fallback. */
  title: (fallback: string) => string;
  lead: (fallback: string) => string;
  bear: (fallback: string) => string;
};

export function useOnboardingCopy(screen: OnboardingCopyScreen): OnboardingCopy {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage?.startsWith("en") ? "en" : "de";
  const slug = onboardingCopySlug(screen);
  const fetchPage = useServerFn(fetchPublicCmsPage);

  const page = useQuery({
    queryKey: ["onboarding-copy", slug, locale],
    staleTime: 60_000,
    queryFn: async () =>
      ((await fetchPage({ data: { slug, locale } }).catch(() => null)) as CmsPagePayload | null) ??
      null,
  });

  const row = page.data;
  const blockText = (blockKey: string): string | null => {
    const block = row?.blocks?.find(
      (candidate) => candidate.isActive && candidate.blockKey === blockKey,
    );
    const text = block?.contentMd?.trim();
    return text ? text : null;
  };

  return {
    slug,
    locale,
    exists: Boolean(row),
    title: (fallback) => row?.heroHeadline?.trim() || fallback,
    lead: (fallback) => row?.heroSubheadline?.trim() || fallback,
    bear: (fallback) => blockText("bear") ?? fallback,
  };
}
