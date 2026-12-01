/**
 * `/login` — the permanent, bookmarkable front door for EXISTING customers.
 *
 * Why this route exists at all: the only sign-in UI used to live inside
 * `AdminAuthGate`, which also carries the conversion funnel
 * (`?intent=signup&next=pricing` → auto-open pricing → Stripe). A returning
 * customer signing in through that door got pushed towards checkout. This
 * route renders the same auth affordances with the funnel deliberately
 * absent, and forces `signin` mode.
 *
 * `ssr: false`: the Supabase session lives in `localStorage`, so only the
 * client can decide between "already signed in" and "show the form".
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { SignInSurface } from "@/components/auth/SignInSurface";
import type { EmailAuthMode } from "@/components/auth/EmailPasswordForm";
import { StartupSplash } from "@/components/branding/StartupSplash";
import { PublicAuthHeader } from "@/components/auth/PublicAuthHeader";
import i18n from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { clearDemoMode } from "@/lib/demo/demoMode";
import { isDemoSandboxFamily } from "@/lib/demo/sandboxPolicy";
import { useAdminFamilyId } from "@/lib/sync/useAdminFamilyId";
import {
  loginOAuthReturnPath,
  resolveLoginDestination,
  resolveLoginNext,
} from "@elija-os/core/auth/loginRedirect";
import {
  cleanOAuthErrorUrl,
  readOAuthCallbackError,
  type OAuthCallbackErrorKind,
} from "@elija-os/core/auth/oauthCallback";
import { withTimeout } from "@elija-os/core/auth/withTimeout";

/**
 * How long a held session may keep waiting on a failing tenant read before we
 * let it into the app anyway. The destination route re-checks auth, so being
 * optimistic here is safe — and far better than showing a sign-in form to
 * somebody who is already signed in.
 */
const TENANT_RETRY_GRACE_MS = 6_000;

export const Route = createFileRoute("/login")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sign in · Elija OS" },
      {
        name: "description",
        content: "Sign in to your Elija OS family account to open the parent control center.",
      },
      { property: "og:title", content: "Sign in · Elija OS" },
      {
        property: "og:description",
        content: "Sign in to your Elija OS family account to open the parent control center.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      // Utility page, not a marketing page.
      { name: "robots", content: "noindex" },
    ],
  }),
  // Route-level fallbacks render outside the app tree, so they read copy
  // straight off the i18n instance instead of the `useTranslation` hook.
  errorComponent: () => (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 text-center">
      <p className="text-sm text-muted-foreground">{i18n.t("auth:loginPage.loadFailed")}</p>
    </main>
  ),
  notFoundComponent: () => (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 text-center">
      <p className="text-sm text-muted-foreground">{i18n.t("auth:loginPage.notFound")}</p>
    </main>
  ),
  component: LoginPage,
});

function LoginPage() {
  const { t } = useTranslation(["auth", "common"]);
  const navigate = useNavigate();
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [oauthErrorKind] = useState<OAuthCallbackErrorKind | null>(() =>
    typeof window === "undefined" ? null : readOAuthCallbackError(window.location.href)?.kind ?? null,
  );
  const [error, setError] = useState(() =>
    oauthErrorKind ? t(`auth:errors.oauth.${oauthErrorKind}`) : "",
  );
  const [retriesExhausted, setRetriesExhausted] = useState(false);
  // `/login` is a sign-in door on purpose; account creation stays on the
  // public demo funnel. The form can still switch if the visitor asks.
  const [mode, setMode] = useState<EmailAuthMode>("signin");
  const { familyId, state: familyState } = useAdminFamilyId();
  const signedOutSandbox = useRef(false);

  // OAuth failure details are one-shot transport data. Keep the safe `next`
  // target, but remove provider internals so reload does not replay the error.
  useEffect(() => {
    if (!oauthErrorKind) return;
    window.history.replaceState(window.history.state, "", cleanOAuthErrorUrl(window.location.href));
  }, [oauthErrorKind]);

  // A bookmarked deep link survives the round trip; anything that is not an
  // `/admin/*` path is discarded by `resolveLoginNext` (no open redirects).
  const next = useMemo(
    () =>
      resolveLoginNext(
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("next")
          : null,
      ),
    [],
  );

  // Session read + live subscription. `getSession()` can wedge behind
  // Supabase's auth lock, so it is always capped.
  useEffect(() => {
    let active = true;
    const subscription = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setHasSession(Boolean(session?.access_token));
    });
    withTimeout(supabase.auth.getSession(), 4_000)
      .then(({ data }) => {
        if (active) setHasSession(Boolean(data.session?.access_token));
      })
      .catch(() => {
        if (active) setHasSession(false);
      });
    return () => {
      active = false;
      subscription.data.subscription.unsubscribe();
    };
  }, []);

  // Give the tenant read a grace window before we stop waiting on it.
  useEffect(() => {
    if (hasSession !== true || familyState === "ready") return;
    const timer = window.setTimeout(() => setRetriesExhausted(true), TENANT_RETRY_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [hasSession, familyState]);

  const destination = resolveLoginDestination({
    hasSession,
    isSandbox: hasSession === true && familyState === "ready" && isDemoSandboxFamily(familyId),
    familyState,
    retriesExhausted,
  });

  // A visitor arriving from the public demo carries a REAL sandbox session.
  // Tear it down before showing the form, otherwise the door bounces back.
  useEffect(() => {
    if (destination !== "signout-then-form" || signedOutSandbox.current) return;
    signedOutSandbox.current = true;
    clearDemoMode();
    void supabase.auth.signOut().finally(() => setHasSession(false));
  }, [destination]);

  useEffect(() => {
    if (destination !== "redirect") return;
    navigate({ to: next, replace: true });
  }, [destination, navigate, next]);

  const handleAuthenticated = useCallback(() => {
    // A fresh real identity must never inherit sandbox chrome from a demo
    // visit on this origin.
    clearDemoMode();
    setHasSession(true);
  }, []);

  if (destination === "splash" || destination === "redirect") {
    return (
      <>
        <PublicAuthHeader />
        <StartupSplash variant="boot" status={t("auth:verifying")} />
      </>
    );
  }

  if (destination === "signout-then-form") {
    return (
      <>
        <PublicAuthHeader />
        <StartupSplash variant="boot" status={t("auth:loginPage.leavingDemo")} />
      </>
    );
  }

  return (
    <SignInSurface
      status={isSigningIn ? t("auth:googleOpening") : t("auth:loginPage.title")}
      mode={mode}
      onModeChange={setMode}
      onAuthenticated={handleAuthenticated}
      // Back to THIS public door (never `/admin/*`): a full-page Google
      // redirect must not land behind the auth gate before the session is
      // written. The destination rides along as `?next=`.
      oauthRedirectPath={loginOAuthReturnPath(
        next,
        typeof window !== "undefined" ? window.location.search : "",
      )}
      isSigningIn={isSigningIn}
      onSigningInChange={setIsSigningIn}
      error={error}
      onError={setError}
      footer={
        <Link
          to="/"
          className="focus-ring inline-flex min-h-11 items-center justify-center rounded-full text-sm font-medium text-white/70 transition-colors hover:text-white/80"
        >
          {t("auth:loginPage.noAccount")}
        </Link>
      }
    />
  );
}
