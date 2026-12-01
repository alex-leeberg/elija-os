import { LogIn } from "lucide-react";
import { useTranslation } from "react-i18next";

import { openLoginOverlay } from "@/lib/auth/loginOverlayStore";
import { cn } from "@/lib/utils";

/**
 * CustomerLoginLink — the quiet "Kunden-Login" affordance shown inside the
 * public demo.
 *
 * Deliberately understated: the demo's primary jobs are "look around" and
 * "Set up Elija OS". A returning customer still needs a findable door, so we
 * offer a muted ghost link that only gains contrast on hover/focus.
 *
 * Opens the sign-in OVERLAY rather than navigating to `/login`: a navigation
 * here is a dead end (the visitor loses the screen they were on). The overlay
 * owns tearing down the sandbox session, and `/login` stays available as a
 * bookmarkable page.
 */
export type CustomerLoginLinkProps = {
  /** `link` = inline in the app header, `pill` = floating drawer corner. */
  variant?: "link" | "pill";
  className?: string;
};

export function CustomerLoginLink({ variant = "link", className }: CustomerLoginLinkProps) {
  const { t } = useTranslation("auth");
  const label = t("customerLogin");

  return (
    <button
      type="button"
      onClick={() => openLoginOverlay()}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        variant === "pill"
          ? "rounded-full border border-border/60 bg-background/80 px-3 py-2 shadow-sm backdrop-blur"
          : "rounded-full px-2 py-2",
        className,
      )}
    >
      <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
      <span className={variant === "link" ? "hidden sm:inline" : undefined}>{label}</span>
    </button>
  );
}
