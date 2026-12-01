/**
 * PublicAuthHeader — the slim blue header shown on every signed-out auth
 * surface (`/login`, `/reset-password`).
 *
 * Why it exists: a visitor whose session expired — typically a demo visitor
 * returning to a backgrounded tab — used to land on a full-bleed blue sign-in
 * screen with no way out. That is a dead end. This header mirrors the legal
 * surfaces (logo left, action right) so there is always a door back to the
 * public site, where the visitor sees the demo and the welcome drawer again.
 *
 * Layout: [logo]                            [ Zurück zu elija.life ]
 */
import { useTranslation } from "react-i18next";

import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";
import { cn } from "@/lib/utils";

export function PublicAuthHeader({ className }: { className?: string }) {
  const { t } = useTranslation(["nav"]);
  const label = t("nav:backToElija");

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-[110] flex items-center gap-3 border-b border-white/10 bg-auth-surface px-4 py-3 text-auth-surface-foreground sm:px-6",
        className,
      )}
    >
      {/* Both affordances go to the public root on purpose: a full document
          navigation, so the signed-out app shell is rebuilt from scratch. */}
      <a href="/" aria-label={label} className="focus-ring shrink-0 rounded-lg">
        <img
          src={STATIC_BRAND_LOGO_URL}
          alt="Elija OS"
          className="h-8 w-8 rounded-lg object-contain"
        />
      </a>
      <div className="min-w-0 flex-1" />
      <a
        href="/"
        className="focus-ring inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-white/70 bg-transparent px-4 text-sm font-semibold text-white transition-colors duration-200 ease-out hover:bg-white/10 motion-reduce:transition-none"
      >
        {label}
      </a>
    </header>
  );
}
