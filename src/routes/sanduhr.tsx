/** `/sanduhr` — free online hourglass (DE first, `?lang=en`). */
import { createFileRoute } from "@tanstack/react-router";
import i18n from "i18next";

import { PublicLocaleSync } from "@/components/i18n/PublicLocalePill";
import { OnlineTimerPage } from "@/components/timer/OnlineTimerPage";
import { fetchActivityCatalog } from "@/lib/catalog/activityCatalog.functions";
import { publicHead } from "@/lib/publicMetadata";
import { breadcrumbs, jsonLdScript, ORGANIZATION } from "@/lib/schemaOrg";
import { resolveRequestLocale } from "@/server/surface.functions";

const PATH = "/sanduhr";

export const Route = createFileRoute("/sanduhr")({
  validateSearch: (s: Record<string, unknown>) => {
    const lang = typeof s.lang === "string" ? s.lang.toLowerCase() : null;
    return lang === "en" || lang === "de" ? { lang } : {};
  },
  loaderDeps: ({ search }) => ({ lang: (search as { lang?: "de" | "en" }).lang }),
  loader: async ({ deps }) => {
    const [{ locale }, list] = await Promise.all([resolveRequestLocale({ data: { lang: deps.lang } }), fetchActivityCatalog()]);
    return { locale: (locale === "en" ? "en" : "de") as "de" | "en", list };
  },
  head: ({ loaderData }) => {
    const locale = loaderData?.locale === "en" ? "en" : "de";
    const t = i18n.getFixedT(locale, "landing");
    const title = t("timer.meta.title"), description = t("timer.meta.description");
    const head = publicHead({ locale, path: PATH, fallbackTitle: title, fallbackDescription: description, image: null });
    return {
      ...head,
      scripts: [jsonLdScript([
        ORGANIZATION,
        { "@type": "WebApplication", name: title, description, url: head.links[0].href, inLanguage: locale, applicationCategory: "UtilitiesApplication", operatingSystem: "Web", offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" } },
        breadcrumbs([{ name: "Elija OS", path: "/" }, { name: locale === "en" ? "Online hourglass" : "Online-Sanduhr", path: PATH }]),
      ])],
    };
  },
  component: Page,
});

function Page() {
  const { locale, list } = Route.useLoaderData();
  return (<><PublicLocaleSync serverLocale={locale} /><OnlineTimerPage list={list} locale={locale} /></>);
}
