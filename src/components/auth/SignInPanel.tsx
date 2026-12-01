import { AlertCircle } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";

import { EmailPasswordForm, type EmailAuthMode } from "@/components/auth/EmailPasswordForm";
import { lovable } from "@/integrations/lovable/index";
import { withTimeout } from "@elija-os/core/auth/withTimeout";
import { isFramedContext, shouldBlockFramedOAuth } from "@elija-os/core/surface/framedOAuth";

/** Past this the broker is not coming back; show a real error, not a spinner. */
const GOOGLE_OAUTH_TIMEOUT_MS = 20_000;


/**
 * SignInPanel — the shared, presentational sign-in block.
 *
 * Extracted from `AdminAuthGate` so the gate and the dedicated `/login`
 * front door render the SAME affordances (Google + email/password + inline
 * password reset) without duplicating any auth logic. The host still owns
 * the surrounding chrome, the splash status text, and what happens after a
 * session exists.
 */
export type SignInPanelProps = {
  mode: EmailAuthMode;
  onModeChange: (mode: EmailAuthMode) => void;
  onAuthenticated: () => void;
  /**
   * Same-origin public path (may include a query string) the OAuth broker
   * should return to. Never a protected route with funnel params stripped by
   * the caller.
   */
  oauthRedirectPath: string;
  isSigningIn: boolean;
  onSigningInChange: (value: boolean) => void;
  error?: string;
  onError: (message: string) => void;
  /** Optional extra affordance below the form (dev-only PIN, links, …). */
  footer?: ReactNode;
};

export function SignInPanel({
  mode,
  onModeChange,
  onAuthenticated,
  oauthRedirectPath,
  isSigningIn,
  onSigningInChange,
  error,
  onError,
  footer,
}: SignInPanelProps) {
  const { t } = useTranslation("auth");
  const [framedBlocked, setFramedBlocked] = useState(false);

  async function signInWithGoogle() {
    // Google refuses to render consent inside an iframe, so in the editor
    // preview the broker promise never settles. Fail instantly instead of
    // spinning for 20 seconds.
    if (
      typeof window !== "undefined" &&
      shouldBlockFramedOAuth({
        framed: isFramedContext(window),
        host: window.location.hostname,
      })
    ) {
      setFramedBlocked(true);
      onError(t("errors.iframeBlocked"));
      return;
    }

    setFramedBlocked(false);
    onSigningInChange(true);
    onError("");


    try {
      // The broker's promise can stay pending forever when the popup is
      // blocked or the `web_message` response never arrives — which is what
      // "Opening Google…" hanging indefinitely looks like. Cap it and always
      // hand control back to the user.
      const result = await withTimeout(
        lovable.auth.signInWithOAuth("google", {
          redirect_uri:
            typeof window !== "undefined"
              ? `${window.location.origin}${oauthRedirectPath}`
              : undefined,
          extraParams: { prompt: "select_account" },
        }),
        GOOGLE_OAUTH_TIMEOUT_MS,
      );

      if (result.error) {
        onError(t("errors.googlePaused"));
        return;
      }

      // A full-page redirect is under way; the browser is leaving this page.
      if (result.redirected) return;

      onAuthenticated();
    } catch {
      onError(t("errors.googleTimeout"));
    } finally {
      onSigningInChange(false);
    }
  }

  return (
    <div className="flex flex-col items-stretch gap-4">
      <button
        type="button"
        onClick={signInWithGoogle}
        disabled={isSigningIn}
        className="focus-ring inline-flex h-14 w-full items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white px-5 text-base font-semibold text-zinc-900 shadow-sm transition-colors hover:bg-zinc-50 disabled:opacity-60"
      >
        <GoogleGlyph />
        <span>{mode === "signup" ? t("googleSignup") : t("google")}</span>
      </button>

      {framedBlocked && typeof window !== "undefined" ? (
        <a
          href={window.location.href}
          target="_blank"
          rel="noopener noreferrer"
          className="focus-ring inline-flex min-h-11 items-center justify-center text-base font-medium text-white/85 underline underline-offset-4 transition-colors hover:text-white"
        >
          {t("openInNewTab")}
        </a>
      ) : null}



      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-white/15" />
        <span className="text-xs font-semibold uppercase tracking-wider text-white/60">{t("divider")}</span>
        <span className="h-px flex-1 bg-white/15" />
      </div>

      <EmailPasswordForm
        mode={mode}
        onModeChange={(next) => {
          onModeChange(next);
          onError("");
        }}
        onAuthenticated={onAuthenticated}
      />

      {footer}

      {error ? (
        <p role="alert" className="flex items-center justify-center gap-2 text-base font-medium text-rose-200">
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

function GoogleGlyph() {
  return (
    <svg
      viewBox="0 0 18 18"
      aria-hidden="true"
      className="h-5 w-5"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M17.64 9.2c0-.64-.06-1.25-.17-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.71v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.61z"
        fill="#4285F4"
      />
      <path
        d="M9 18c2.43 0 4.47-.81 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.32A9 9 0 0 0 9 18z"
        fill="#34A853"
      />
      <path
        d="M3.97 10.71A5.41 5.41 0 0 1 3.68 9c0-.59.1-1.17.29-1.71V4.97H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.03l3.01-2.32z"
        fill="#FBBC05"
      />
      <path
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.97L3.97 7.3C4.68 5.18 6.66 3.58 9 3.58z"
        fill="#EA4335"
      />
    </svg>
  );
}
