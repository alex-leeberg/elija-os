import type { ReactNode } from "react";

import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";
import { cn } from "@/lib/utils";

type StartupSplashProps = {
  status?: string;
  tone?: "info" | "error";
  children?: ReactNode;
  /**
   * `form` (default) keeps the sign-in look: no big logo (it lives in
   * `PublicAuthHeader` and was covered by the form on phones).
   * `boot` is the calm "software is starting" screen: large app icon, a thin
   * loading bar and one short status line — like an iPhone/macOS start.
   */
  variant?: "form" | "boot";
  /** @deprecated use `variant="boot"`. */
  showLogo?: boolean;
  /** Stacking layer; raise it when the splash opens over existing surfaces. */
  zClassName?: string;
};

/**
 * Unified startup splash for every pre-app state. Purely presentational:
 * it never waits, delays or decides anything — the caller unmounts it the
 * moment the app is ready.
 */
export function StartupSplash({
  status,
  tone = "info",
  children,
  variant,
  showLogo = false,
  zClassName = "z-[100]",
}: StartupSplashProps) {
  const isBoot = variant === "boot" || showLogo;

  if (isBoot) {
    const isError = tone === "error";
    return (
      <main
        className={cn(
          "fixed inset-0 flex min-h-[100dvh] flex-col items-center justify-center bg-auth-surface px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-auth-surface-foreground",
          zClassName,
        )}
      >
        <div className="flex w-full max-w-xs flex-col items-center">
          <img
            src={STATIC_BRAND_LOGO_URL}
            alt="Elija OS"
            className="h-24 w-24 rounded-[22%] shadow-lg md:h-28 md:w-28"
            draggable={false}
          />
          {/* Fixed-height slot: logo never jumps between states. */}
          <div className="mt-10 flex h-1 w-40 items-center">
            {isError ? null : (
              <div
                role="progressbar"
                aria-label={status ?? "Elija OS"}
                className="h-1 w-full overflow-hidden rounded-full bg-white/20"
              >
                <div className="elija-boot-bar h-full w-full origin-left rounded-full bg-white" />
              </div>
            )}
          </div>
          <p
            className={cn(
              "mt-5 min-h-6 text-center text-base font-medium",
              isError ? "text-rose-200" : "text-white/75",
            )}
            aria-live="polite"
          >
            {status}
          </p>
          {children ? <div className="mt-6 w-full">{children}</div> : null}
        </div>
      </main>
    );
  }

  return (
    <main className={cn(
        "fixed inset-0 flex min-h-[100dvh] flex-col bg-auth-surface text-auth-surface-foreground animate-in fade-in duration-300",
        zClassName,
      )}>
      <div className="flex flex-1 items-center justify-center px-6" />

      {/* Bottom half — subtle status + actions, thumb-reachable. */}
      <div className="flex flex-1 flex-col items-center px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-6">
        {status ? (
          <p
            className={cn(
              "text-sm font-medium tracking-wide",
              tone === "error" ? "text-rose-300" : "text-white/60",
            )}
            aria-live="polite"
          >
            {status}
          </p>
        ) : null}
        {children ? <div className="mt-6 w-full max-w-xs">{children}</div> : null}
      </div>
    </main>
  );
}
