import { useTranslation } from "react-i18next";

import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";

type Props = {
  getAccessToken?: () => Promise<string>;
  isAdmin?: boolean;
  familyId?: string | null;
};

export function BrandingSection(_props: Props) {
  const { t } = useTranslation(["settings"]);
  return (
    <div className="rounded-3xl bg-card p-6 text-card-foreground shadow-sm">
      <h3 className="text-xl font-semibold tracking-normal">{t("settings:branding.title")}</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        {t("settings:branding.description")}
      </p>

      <div className="mt-5 flex items-center gap-5">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-muted shadow-sm">
          <img
            src={STATIC_BRAND_LOGO_URL}
            alt={t("settings:branding.alt")}
            className="h-full w-full object-cover"
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-base font-semibold">{t("settings:branding.appName")}</span>
          <span className="text-sm font-medium text-emerald-600">
            {t("settings:branding.active")}
          </span>
          <span className="text-sm text-muted-foreground">
            {t("settings:branding.tip")}
          </span>
        </div>
      </div>
    </div>
  );
}
