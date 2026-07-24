/**
 * Brand logo is now a static asset shipped with the app. We keep this hook
 * (and the cache helpers) as no-op shims so existing call sites keep working
 * without churn.
 */
export const STATIC_BRAND_LOGO_URL = "/elija-logo.png";

export function readCachedBrandLogo(): string | null {
  return STATIC_BRAND_LOGO_URL;
}

export function writeCachedBrandLogo(_url: string | null) {
  /* no-op: logo is static */
}

export function useBrandLogo(): string {
  return STATIC_BRAND_LOGO_URL;
}
