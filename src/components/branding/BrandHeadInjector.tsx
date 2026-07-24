import { useEffect } from "react";

import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";

/**
 * Imperatively writes the static Elija OS logo into <head> as the favicon
 * and Apple touch icon. TanStack `head()` is static at build time, so this
 * client-side mutation ensures Add-to-Home-Screen and the favicon both
 * pick up the shipped brand asset.
 *
 * NOTE: The PWA manifest link is intentionally NOT managed here. iOS Safari
 * reads <link rel="manifest"> from the SSR HTML at install time and ignores
 * client-side DOM mutations, so each top-level route owns its own manifest
 * link via TanStack's `head().links` (see src/routes/index.tsx and
 * src/routes/admin.tsx).
 */
export function BrandHeadInjector() {
  useEffect(() => {
    if (typeof document === "undefined") return;

    const upsertLink = (rel: string, href: string) => {
      let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (!el) {
        el = document.createElement("link");
        el.rel = rel;
        document.head.appendChild(el);
      }
      el.href = href;
    };

    upsertLink("icon", STATIC_BRAND_LOGO_URL);
    upsertLink("shortcut icon", STATIC_BRAND_LOGO_URL);
    upsertLink("apple-touch-icon", STATIC_BRAND_LOGO_URL);
    upsertLink("apple-touch-icon-precomposed", STATIC_BRAND_LOGO_URL);
  }, []);

  return null;
}
