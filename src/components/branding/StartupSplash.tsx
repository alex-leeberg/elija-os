import type { ReactNode } from "react";

import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";
import { cn } from "@/lib/utils";

type StartupSplashProps = {
  status?: string;
  tone?: "info" | "error";
  children?: ReactNode;
};

/**
 * Unified white startup splash used for every pre-app state (checking
 * session, verifying access, signed-out, error, unauthorized). The logo
 * stays centered across all states so swapping between them never causes
 * a flicker. Status text and any action UI live in the lower half so the
 * primary CTA is reachable by thumb on iPhone-sized devices.
 */
export function StartupSplash({ status, tone = "info", children }: StartupSplashProps) {
  return (
    <main className="fixed inset-0 z-[100] flex min-h-[100dvh] flex-col bg-[#0d254d] text-white animate-in fade-in duration-300">
      {/* Top half — logo, perfectly centered. */}
      <div className="flex flex-1 items-center justify-center px-6">
        <img
          src={STATIC_BRAND_LOGO_URL}
          alt="Elija OS"
          className="h-24 w-24 rounded-3xl shadow-sm"
          draggable={false}
        />
      </div>

      {/* Bottom half — subtle status + actions, thumb-reachable. */}
      <div className="flex flex-1 flex-col items-center px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-6">
        {status ? (
          <p
            className={cn(
              "text-xs font-medium tracking-wide",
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
