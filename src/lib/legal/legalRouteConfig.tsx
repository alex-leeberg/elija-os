/**
 * legalRouteConfig — one shared route configuration for every legal page.
 *
 * Each legal slug owns a real top-level route (`/impressum`, `/datenschutz`, …)
 * so the URL can be handed to Stripe and indexed. They only differ by slug, so
 * the loader, `head()` and component live here once.
 *
 * Language: German is the bare path, English is `?lang=en` (same scheme as the
 * Science Hub), with a self-canonical and an hreflang pair per page.
 */
import { notFound, useLoaderData } from "@tanstack/react-router";

import { InfoPublicPage } from "@/components/legal/InfoPublicPage";
import { LegalPublicPage } from "@/components/legal/LegalPublicPage";
import { NotFoundView } from "@/components/shell/NotFoundView";
import { PublicLocaleSync } from "@/components/i18n/PublicLocalePill";
import { publicPageSeo } from "@/lib/publicSeo";
import { firstGalleryImage, publicHead } from "@/lib/publicMetadata";
import { fetchPublicCmsPage } from "@/server/cms.functions";
import { resolveRequestLocale } from "@/server/surface.functions";
import type { CmsPagePayload } from "@/lib/cms.types";
import {
  isInfoPageSlug,
  publicCmsPath,
  type PublicCmsPageSlug,
} from "@elija-os/core/legal/infoPages";
import type { LegalPageSlug } from "@elija-os/core/legal/legalRoutes";

type LegalLoaderData = { page: CmsPagePayload; locale: "de" | "en"; socialImage: string | null };

export function legalRouteConfig(slug: PublicCmsPageSlug) {
  return {
    validateSearch: (search: Record<string, unknown>): { lang?: "de" | "en" } => {
      const lang = typeof search.lang === "string" ? search.lang.toLowerCase() : null;
      return lang === "en" || lang === "de" ? { lang } : {};
    },
    loaderDeps: ({ search }: { search: { lang?: "de" | "en" } }) => ({ lang: search.lang }),
    loader: async ({ deps }: { deps: { lang?: "de" | "en" } }): Promise<LegalLoaderData> => {
      const { locale } = await resolveRequestLocale({ data: { lang: deps.lang } });
      const [page, letter] = await Promise.all([
        fetchPublicCmsPage({ data: { slug, locale } }),
        fetchPublicCmsPage({ data: { slug: "founders-letter", locale } }).catch(() => null),
      ]);
      if (!page) throw notFound();
      // Gallery entries and the founder portrait are separate fields by design;
      // only the first actual gallery photo may become the legal fallback.
      const socialImage = firstGalleryImage(letter);
      return { page: page as CmsPagePayload, locale, socialImage };
    },
    head: ({ loaderData }: { loaderData?: LegalLoaderData }) => {
      const locale = loaderData?.locale ?? "de";
      if (!loaderData) {
        const { title } = publicPageSeo(slug, locale);
        return { meta: [{ title }, { name: "robots", content: "noindex" }] };
      }
      const { title, description } = publicPageSeo(slug, locale);
      return publicHead({ locale, path: publicCmsPath(slug), fallbackTitle: title, fallbackDescription: description, page: loaderData.page, image: loaderData.socialImage, preferGalleryImage: true, type: "article" });
    },
    notFoundComponent: () => <NotFoundView bodyKey="cms:page.notFoundBody" />,
    errorComponent: () => <NotFoundView bodyKey="cms:page.loadError" />,
    component: function LegalRoutePage() {
      return <LegalPage slug={slug} />;
    },
  };
}

function LegalPage({ slug }: { slug: PublicCmsPageSlug }) {
  // Loader data is read non-strictly so the same component serves all seven
  // routes without knowing which one mounted it.
  const data = useLoaderData({ strict: false }) as LegalLoaderData;
  return (
    <>
      <PublicLocaleSync serverLocale={data.locale} />
      {isInfoPageSlug(slug) ? (
        <InfoPublicPage page={data.page} slug={slug} />
      ) : (
        <LegalPublicPage page={data.page} slug={slug as LegalPageSlug} />
      )}
    </>
  );
}
