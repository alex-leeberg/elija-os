/**
 * NotFoundView — the one designed 404 surface, used by the root not-found, the
 * router default and the CMS/legal routes when a slug is missing.
 *
 * Logo, big 404, calm copy, and the same "Elija OS ansehen" action the legal
 * header uses. Always `noindex` (set by the route that renders it).
 */
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";
import { GlassPanel } from "@/components/ui/glass-panel";

export function NotFoundView({ bodyKey }: { bodyKey?: string }) {
  const { t } = useTranslation(["nav", "cms"]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 py-12">
      <GlassPanel className="w-full max-w-md p-8 text-center">
        <img
          src={STATIC_BRAND_LOGO_URL}
          alt="Elija OS"
          className="mx-auto h-14 w-14 rounded-2xl object-contain"
        />
        <p className="mt-6 text-5xl font-bold tracking-tight text-foreground">404</p>
        <h1 className="mt-3 text-xl font-semibold text-foreground">{t("nav:notFoundTitle")}</h1>
        <p className="mt-2 text-base leading-relaxed text-slate-700">
          {bodyKey ? t(bodyKey) : t("nav:notFoundBody")}
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors duration-200 ease-out hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
        >
          {t("nav:viewElijaOs")}
        </Link>
      </GlassPanel>
    </main>
  );
}
