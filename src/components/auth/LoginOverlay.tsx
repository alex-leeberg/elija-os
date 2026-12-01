/**
 * LoginOverlay — the sign-in door as a full-screen overlay instead of a route.
 *
 * `/login` remains a real, bookmarkable page (unchanged). This overlay exists
 * because inside the demo a navigation to `/login` is a dead end: the visitor
 * loses the screen they were reading. Here they can close with the X and land
 * back exactly where they were.
 *
 * Same panel, same auth logic, `signin` forced, and NO conversion funnel — the
 * Stripe signup path is a separate flow and is deliberately untouched.
 */
import { useCallback, useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import type { EmailAuthMode } from "@/components/auth/EmailPasswordForm";
import { SignInSurface } from "@/components/auth/SignInSurface";
import { clearDemoMode } from "@/lib/demo/demoMode";
import { closeLoginOverlay, useLoginOverlay } from "@/lib/auth/loginOverlayStore";
import {
  loginOAuthReturnPath,
  resolveOverlayLoginDestination,
} from "@elija-os/core/auth/loginRedirect";
import { useRegisterPublicOverlay } from "@/lib/overlays/publicOverlayStack";
import { shouldTearDownDemo } from "@elija-os/core/auth/loginTeardown";

export function LoginOverlay() {
  const { open, returnPath } = useLoginOverlay();
  const { t } = useTranslation(["auth", "common"]);
  const navigate = useNavigate();

  const [mode, setMode] = useState<EmailAuthMode>("signin");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState("");

  // The letter behind must survive a sign-in detour.
  useRegisterPublicOverlay("login", open);

  // Every fresh open starts clean: no stale error, always the sign-in tab.
  useEffect(() => {
    if (!open) return;
    setError("");
    setMode("signin");
  }, [open]);

  const handleAuthenticated = useCallback(() => {
    if (shouldTearDownDemo({ authenticated: true })) clearDemoMode();
    closeLoginOverlay();
    void navigate({ to: resolveOverlayLoginDestination(returnPath), replace: true });
  }, [navigate, returnPath]);

  // Cancel-safe teardown: demo chrome is cleared only when the document is
  // ACTUALLY leaving for the identity broker. Clearing it the moment the
  // visitor pressed "Continue with Google" left anyone who backed out at the
  // consent screen inside a sandbox that no longer looked like one.
  useEffect(() => {
    if (!isSigningIn) return;
    const onLeaving = () => {
      if (shouldTearDownDemo({ redirected: true })) clearDemoMode();
    };
    window.addEventListener("pagehide", onLeaving);
    return () => window.removeEventListener("pagehide", onLeaving);
  }, [isSigningIn]);

  if (!open) return null;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) closeLoginOverlay();
      }}
    >
      <Dialog.Portal>
        {/* The surface itself is opaque full-screen, so the content layer only
            has to trap focus and carry the accessible name. */}
        <Dialog.Content className="fixed inset-0 z-[200] outline-none">
          <Dialog.Title className="sr-only">{t("auth:loginOverlay.title")}</Dialog.Title>
          <Dialog.Description className="sr-only">
            {t("auth:loginOverlay.subtitle")}
          </Dialog.Description>
          {/* Same look as `/login`; only the top-right affordance differs: an X
              that returns the visitor to the screen they came from. */}
          <SignInSurface
            chrome="overlay"
            onClose={closeLoginOverlay}
            status={isSigningIn ? t("auth:googleOpening") : t("auth:loginPage.title")}
            mode={mode}
            onModeChange={setMode}
            onAuthenticated={handleAuthenticated}
            // Same-origin public path, never a protected route: the session is
            // written only after the redirect lands. Defaults to the screen the
            // visitor opened the overlay from.
            oauthRedirectPath={loginOAuthReturnPath(resolveOverlayLoginDestination(returnPath))}
            isSigningIn={isSigningIn}
            onSigningInChange={setIsSigningIn}
            error={error}
            onError={setError}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Kept beside the overlay so callers import one module. */
export { openLoginOverlay } from "@/lib/auth/loginOverlayStore";
