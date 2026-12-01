/**
 * SignInSurface — the ONE sign-in look, shared by every door.
 *
 * There used to be three different-looking sign-in screens: the `/login`
 * page, the expired-session screen inside `AdminAuthGate`, and the overlay
 * opened from the public demo (a light modal header around a dark card).
 * They now all render this surface; only the top-right affordance differs:
 *
 *  - `chrome="page"`    → `PublicAuthHeader` (logo + "Zurück zu elija.life")
 *  - `chrome="overlay"` → a single round close button (X)
 *
 * No big centered logo anywhere: the logo lives in the header, and on phones
 * the large one was covered by the form.
 */
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { EmailAuthMode } from "@/components/auth/EmailPasswordForm";
import { PublicAuthHeader } from "@/components/auth/PublicAuthHeader";
import { SignInPanel } from "@/components/auth/SignInPanel";
import { StartupSplash } from "@/components/branding/StartupSplash";
import { PublicLocalePill } from "@/components/i18n/PublicLocalePill";

export type SignInSurfaceProps = {
  /** Status line above the panel (e.g. "Bei deinem Familienkonto anmelden"). */
  status: string;
  chrome?: "page" | "overlay";
  /** Required for `chrome="overlay"`. */
  onClose?: () => void;
  mode: EmailAuthMode;
  onModeChange: (mode: EmailAuthMode) => void;
  onAuthenticated: () => void;
  oauthRedirectPath: string;
  isSigningIn: boolean;
  onSigningInChange: (value: boolean) => void;
  error?: string;
  onError: (message: string) => void;
  footer?: ReactNode;
};

export function SignInSurface({
  status,
  chrome = "page",
  onClose,
  error,
  footer,
  ...panel
}: SignInSurfaceProps) {
  const { t } = useTranslation(["common"]);

  return (
    <>
      {chrome === "page" ? <PublicAuthHeader /> : null}
      <StartupSplash status={status} tone={error ? "error" : "info"}>
        {/* The floating pill is a fixed-position affordance; inside the
            overlay it would sit under the close button, so it stays on the
            full-page doors only. */}
        {chrome === "page" ? <PublicLocalePill syncSearch={false} /> : null}
        <SignInPanel {...panel} error={error} footer={footer} />
      </StartupSplash>
      {chrome === "overlay" ? (
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common:close", { defaultValue: "Close" })}
          className="focus-ring fixed right-4 top-[max(env(safe-area-inset-top),0.75rem)] z-[101] flex h-11 w-11 items-center justify-center rounded-full border border-white/70 bg-transparent text-white transition-colors duration-200 ease-out hover:bg-white/10 motion-reduce:transition-none"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      ) : null}
    </>
  );
}
