/**
 * footerDoors — the ONE way to open the footer pages (legal/CMS drawer,
 * Features and Tide overlays, pricing). The quiet footer and the Settings
 * "Über Elija OS" rows share it, so both always open the same surface.
 */
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { useLegalDrawer } from "@/components/legal/LegalDrawerProvider";
import { openFeaturesOverlay } from "@/lib/features/featuresOverlayStore";
import { openTideOverlay } from "@/lib/energy/tideOverlayStore";
import type { HubLegalSlug } from "@/lib/demo/foundersHubRoute";
import { publicCmsPath } from "@elija-os/core/legal/infoPages";

export function useFooterDoors() {
  const { openLegal, hosted } = useLegalDrawer();
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const search = i18n.resolvedLanguage === "en" ? { lang: "en" as const } : undefined;
  return {
    openPage(slug: HubLegalSlug) {
      if (hosted) {
        openLegal(slug);
        return;
      }
      void navigate({ to: publicCmsPath(slug) as string, search } as never);
    },
    openFeatures: () => openFeaturesOverlay(),
    openTide: () => openTideOverlay(),
    openPricing: () => void navigate({ to: "/preise", search } as never),
  };
}
