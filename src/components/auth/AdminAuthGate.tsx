import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { supabase } from "@/integrations/supabase/client";
import { verifyAdminAccessState } from "@/server/adminSettings.functions";
import { StartupSplash } from "@/components/branding/StartupSplash";
import { OnboardingGuard } from "@/components/onboarding/OnboardingGuard";
import type { EmailAuthMode } from "@/components/auth/EmailPasswordForm";
import { SignInSurface } from "@/components/auth/SignInSurface";
import { clearDemoMode } from "@/lib/demo/demoMode";
import { resetFounderFlagCache } from "@/lib/founder/useFounderFlag";
import { loginOAuthReturnPath } from "@elija-os/core/auth/loginRedirect";
import {
  classifyVerifyFailure,
  isBackendSaturationFailure,
  verifyRetryDelayMs,
} from "@elija-os/core/auth/verifyFailure";
import { hasPendingOAuthRedirect, withTimeout } from "@elija-os/core/auth/withTimeout";

import { isDevBypassRequested, maybeAutoSignInDevParent } from "@/lib/devSandbox/devAuthBypass";

/**
 * `reconnecting` exists because the old gate collapsed "the server did not
 * answer" into "you are signed out" — which logged valid customers out
 * whenever the worker was saturated. A session that exists NEVER renders the
 * signed-out gate; it retries instead.
 */
type AuthState =
  | "checking"
  | "reconnecting"
  | "saturated"
  | "authorized"
  | "signed-out"
  | "unauthorized"
  | "error";

type AdminAuthGateProps = {
  children: ReactNode;
  /**
   * Where the user should land after OAuth completes. Defaults to `/admin`
   * (parent shell). The standalone kid iPad mount passes `"/"` so a fresh
   * sign-in returns to the Kid View instead of bouncing into `/admin/live`.
   */
  redirectTo?: string;
};

/**
 * Where the OAuth broker returns to. Never a protected path: on a full-page
 * redirect the session may not be written yet, which is exactly how a
 * sign-in appears to "hang" and bounce back to the gate.
 */
function oauthReturnPath(redirectTo: string): string {
  const search = typeof window !== "undefined" ? window.location.search : "";
  if (redirectTo === "/") return `/${search}`;
  const currentPath =
    typeof window !== "undefined" && window.location.pathname.startsWith("/admin")
      ? `${window.location.pathname}${search}`
      : redirectTo;
  // Encode the whole protected destination. This keeps both `view=kid` and
  // the Stripe `intent=signup&next=pricing` hand-off intact after `/login`
  // verifies the new session.
  return loginOAuthReturnPath(currentPath);
}

export function AdminAuthGate({ children, redirectTo = "/admin" }: AdminAuthGateProps) {
  const { t } = useTranslation("auth");
  const verifyAccess = useServerFn(verifyAdminAccessState);
  const [authState, setAuthState] = useState<AuthState>("checking");
  const authStateRef = useRef<AuthState>("checking");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState("");
  // ?intent=signup arrives from the public demo CTA — same funnel, but framed
  // as account creation so the visitor knows they are starting fresh.
  const [emailMode, setEmailMode] = useState<EmailAuthMode>("signin");
  const [wantsSignup, setWantsSignup] = useState(false);
  useEffect(() => {
    const signup = new URLSearchParams(window.location.search).get("intent") === "signup";
    setWantsSignup(signup);
    if (signup) setEmailMode("signup");
  }, []);

  useEffect(() => {
    authStateRef.current = authState;
  }, [authState]);

  // Dev-only: on `?devBypass=1`, auto-sign-in as the seeded dev test parent.
  // Tree-shaken on production hosts via `isDevOrPreviewEnv()` inside the helper.
  useEffect(() => {
    if (!isDevBypassRequested()) return;
    void maybeAutoSignInDevParent();
  }, []);

  useEffect(() => {
    let isMounted = true;
    let retryTimer: number | undefined;
    let oauthGraceTimer: number | undefined;
    const MAX_ATTEMPTS = 4;
    // A hung serverFn used to leave the gate on "checking" forever. Cap it.
    const VERIFY_TIMEOUT_MS = 9_000;
    // While the OAuth response is still in the URL, Supabase has not written
    // the session yet — "no token" is not yet an answer.
    const OAUTH_GRACE_MS = 8_000;

    function markSignedOut() {
      if (!isMounted) return;
      if (hasPendingOAuthRedirect(window.location.href)) {
        // Hold the splash; `onAuthStateChange` will fire once the code
        // exchange lands. Fall back to signed-out if it never does.
        setAuthState("checking");
        window.clearTimeout(oauthGraceTimer);
        oauthGraceTimer = window.setTimeout(() => {
          if (isMounted && authStateRef.current !== "authorized") setAuthState("signed-out");
        }, OAUTH_GRACE_MS);
        return;
      }
      setAuthState("signed-out");
    }

    async function verifySession(accessToken?: string, attempt = 0) {
      if (!accessToken) {
        markSignedOut();
        return;
      }
      window.clearTimeout(oauthGraceTimer);
      if (authStateRef.current !== "authorized") {
        setAuthState(attempt === 0 ? "checking" : "reconnecting");
      }
      try {
        await withTimeout(verifyAccess({ data: { accessToken } }), VERIFY_TIMEOUT_MS);
        if (isMounted) setAuthState("authorized");
      } catch (verifyError) {
        if (!isMounted) return;
        const kind = classifyVerifyFailure(verifyError);
        if (kind === "rejected") {
          const message = verifyError instanceof Error ? verifyError.message : String(verifyError);
          if (message.includes("unauthorized-admin-email")) {
            resetFounderFlagCache();
            await supabase.auth.signOut();
            setAuthState("unauthorized");
            return;
          }
          // The token itself is no longer valid — a real sign-out.
          setAuthState("signed-out");
          return;
        }
        // Transient (worker saturation, 502, timeout): keep the session and
        // retry with backoff. Never fall back to the signed-out gate.
        if (attempt + 1 < MAX_ATTEMPTS) {
          if (authStateRef.current !== "authorized") setAuthState("reconnecting");
          retryTimer = window.setTimeout(() => {
            if (isMounted) void verifySession(accessToken, attempt + 1);
          }, verifyRetryDelayMs(attempt));
          return;
        }
        if (authStateRef.current === "authorized") return;
        // Honest terminal state: the session is valid, the backend is not
        // answering. Showing the sign-in form here is what produced the
        // infinite login loop.
        setAuthState(isBackendSaturationFailure(verifyError) ? "saturated" : "error");
      }
    }

    const subscription = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      window.clearTimeout(retryTimer);
      void verifySession(session?.access_token);
    });

    // `getSession()` can itself wedge behind Supabase's auth lock; never let
    // that stall the first paint decision.
    withTimeout(supabase.auth.getSession(), 4_000)
      .then(({ data }) => {
        if (!isMounted) return;
        void verifySession(data.session?.access_token);
      })
      .catch(() => {
        if (isMounted) markSignedOut();
      });

    return () => {
      isMounted = false;
      window.clearTimeout(retryTimer);
      window.clearTimeout(oauthGraceTimer);
      subscription.data.subscription.unsubscribe();
    };
  }, [verifyAccess]);

  /**
   * Email/password never leaves the page, so `?intent=signup&next=pricing`
   * is still in the URL. Only the kid mount (`redirectTo === "/"`) has no
   * pricing drawer host, so hop to the admin shell in that one case.
   */
  function handleEmailAuthenticated() {
    // A new real identity must never inherit the sandbox chrome from a
    // previous demo visit on this origin.
    clearDemoMode();
    resetFounderFlagCache();
    setAuthState("checking");
    if (redirectTo !== "/") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("next") !== "pricing") return;
    window.location.assign(`/admin?${params.toString()}`);
  }

  async function tryAnotherAccount() {
    clearDemoMode();
    // A new identity must not inherit the previous one's founder answer.
    resetFounderFlagCache();
    await supabase.auth.signOut();
    setAuthState("signed-out");
    setError("");
  }

  if (authState === "checking") {
    return <StartupSplash variant="boot" status={t("verifying")} />;
  }

  if (authState === "reconnecting") {
    return <StartupSplash variant="boot" status={t("reconnecting")} />;
  }

  if (authState === "saturated") {
    return (
      <StartupSplash variant="boot" status={t("backendSaturated")} tone="error">
        <p className="text-center text-sm text-white/70">{t("backendSaturatedHint")}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex h-12 w-full items-center justify-center rounded-full border border-white/20 bg-white/5 px-5 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          {t("retry", { ns: "common" })}
        </button>
      </StartupSplash>
    );
  }

  if (authState === "unauthorized") {
    return (
      <StartupSplash variant="boot" status={t("unauthorized")} tone="error">
        <button
          type="button"
          onClick={tryAnotherAccount}
          className="inline-flex h-12 w-full items-center justify-center rounded-full border border-white/20 bg-white/5 px-5 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          {t("tryAnother")}
        </button>
      </StartupSplash>
    );
  }

  if (authState === "error") {
    return (
      <StartupSplash variant="boot" status={t("verifyFailed")} tone="error">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex h-12 w-full items-center justify-center rounded-full border border-white/20 bg-white/5 px-5 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          {t("retry", { ns: "common" })}
        </button>
      </StartupSplash>
    );
  }

  if (authState === "signed-out") {
    return (
      // Exactly the `/login` look (header with the door back to the public
      // site, no big centered logo, language pill).
      <SignInSurface
        status={
          isSigningIn
            ? t("googleOpening")
            : wantsSignup || emailMode === "signup"
              ? t("signUpTitle")
              : t("signInTitle")
        }
        mode={emailMode}
        onModeChange={setEmailMode}
        onAuthenticated={handleEmailAuthenticated}
        // OAuth must return to a PUBLIC path — a protected route can be
        // reached before Supabase has written the session. `/login` is
        // session-aware and forwards to the real destination, and the
        // conversion intent (?intent=signup&next=pricing) rides along.
        oauthRedirectPath={oauthReturnPath(redirectTo)}
        isSigningIn={isSigningIn}
        onSigningInChange={setIsSigningIn}
        error={error}
        onError={setError}
      />
    );
  }


  return <OnboardingGuard>{children}</OnboardingGuard>;
}
