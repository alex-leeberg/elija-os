import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";

import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { verifyAdminAccessState } from "@/server/adminSettings.functions";
import { signInWithMasterPinFn } from "@/server/adminPinAuth.functions";
import { StartupSplash } from "@/components/branding/StartupSplash";
import {
  isDevBypassRequested,
  maybeAutoSignInDevParent,
} from "@/lib/devSandbox/devAuthBypass";

type AuthState = "checking" | "authorized" | "signed-out" | "unauthorized" | "error";
type SignInMode = "google" | "pin";

type AdminAuthGateProps = {
  children: ReactNode;
  /**
   * Where the user should land after OAuth completes. Defaults to `/admin`
   * (parent shell). The standalone kid iPad mount passes `"/"` so a fresh
   * sign-in returns to the Kid View instead of bouncing into `/admin/live`.
   */
  redirectTo?: string;
};

const PIN_LENGTH = 6;

export function AdminAuthGate({ children, redirectTo = "/admin" }: AdminAuthGateProps) {

  const verifyAccess = useServerFn(verifyAdminAccessState);
  const signInWithPin = useServerFn(signInWithMasterPinFn);
  const [authState, setAuthState] = useState<AuthState>("checking");
  const authStateRef = useRef<AuthState>("checking");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<SignInMode>("google");
  const [pin, setPin] = useState("");
  const [pinSubmitting, setPinSubmitting] = useState(false);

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
    async function verifySession(accessToken?: string) {
      if (!accessToken) {
        setAuthState("signed-out");
        return;
      }
      if (authStateRef.current !== "authorized") {
        setAuthState("checking");
      }
      try {
        await verifyAccess({ data: { accessToken } });
        if (isMounted) setAuthState("authorized");
      } catch (verifyError) {
        if (!isMounted) return;
        const message = verifyError instanceof Error ? verifyError.message : String(verifyError);
        if (message.includes("unauthorized-admin-email")) {
          await supabase.auth.signOut();
          setAuthState("unauthorized");
          return;
        }
        if (authStateRef.current !== "authorized") {
          setAuthState("error");
        }
      }
    }

    const fallbackTimer = window.setTimeout(() => {
      if (isMounted && authStateRef.current !== "authorized") setAuthState("signed-out");
    }, 900);

    const subscription = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      window.clearTimeout(fallbackTimer);
      void verifySession(session?.access_token);
    });

    supabase.auth.getSession().then(({ data }) => {
      if (!isMounted) return;
      window.clearTimeout(fallbackTimer);
      void verifySession(data.session?.access_token);
    });

    return () => {
      isMounted = false;
      window.clearTimeout(fallbackTimer);
      subscription.data.subscription.unsubscribe();
    };
  }, [verifyAccess]);

  async function signInWithGoogle() {
    setIsSigningIn(true);
    setError("");

    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: typeof window !== "undefined" ? `${window.location.origin}${redirectTo}` : undefined,
      extraParams: { prompt: "select_account" },
    });


    if (result.error) {
      setError("Sign-in paused. Try again when ready.");
      setIsSigningIn(false);
      return;
    }

    if (result.redirected) return;

    setAuthState("checking");
    setIsSigningIn(false);
  }

  async function tryAnotherAccount() {
    await supabase.auth.signOut();
    setAuthState("signed-out");
    setError("");
  }

  async function submitPin(currentPin: string) {
    if (currentPin.length !== PIN_LENGTH) return;
    setPinSubmitting(true);
    setError("");
    try {
      const result = await signInWithPin({ data: { pin: currentPin } });
      const { error: setErr } = await supabase.auth.setSession({
        access_token: result.accessToken,
        refresh_token: result.refreshToken,
      });
      if (setErr) throw setErr;
      try {
        window.localStorage.setItem("elija.adminPinSession", "1");
      } catch {
        /* localStorage may be blocked; non-fatal */
      }
      setAuthState("checking");
      setPin("");
    } catch (signInError) {
      const message =
        signInError instanceof Error ? signInError.message : String(signInError);
      if (message.includes("rate-limited")) {
        setError("Too many attempts. Try again in 15 minutes.");
      } else if (message.includes("not-configured")) {
        setError("Master PIN is not configured yet.");
      } else if (message.includes("invalid")) {
        setError("Wrong PIN.");
      } else {
        setError("Could not sign in with PIN.");
      }
      setPin("");
    } finally {
      setPinSubmitting(false);
    }
  }

  function onPinChange(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, PIN_LENGTH);
    setPin(digits);
    if (digits.length === PIN_LENGTH) {
      void submitPin(digits);
    }
  }

  if (authState === "checking") {
    return <StartupSplash status="Verifying access…" />;
  }

  if (authState === "unauthorized") {
    return (
      <StartupSplash status="This Google account isn't approved for ElijaOS Admin." tone="error">
        <button
          type="button"
          onClick={tryAnotherAccount}
          className="inline-flex h-12 w-full items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-medium text-zinc-900 shadow-sm transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
        >
          Try another account
        </button>
      </StartupSplash>
    );
  }

  if (authState === "error") {
    return (
      <StartupSplash status="Could not verify access." tone="error">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex h-12 w-full items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-medium text-zinc-900 shadow-sm transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
        >
          Retry
        </button>
      </StartupSplash>
    );
  }

  if (authState === "signed-out") {
    return (
      <StartupSplash
        status={
          mode === "google"
            ? isSigningIn
              ? "Opening Google…"
              : "Parent access"
            : pinSubmitting
              ? "Signing in…"
              : "Enter your 6-digit Master PIN"
        }
        tone={error ? "error" : "info"}
      >
        {mode === "google" ? (
          <div className="flex flex-col items-stretch gap-3">
            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={isSigningIn}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white px-5 text-sm font-medium text-zinc-900 shadow-sm transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-60"
            >
              <GoogleGlyph />
              <span>Continue with Google</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("pin");
                setError("");
              }}
              className="inline-flex h-10 items-center justify-center rounded-full text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900"
            >
              Use Master PIN
            </button>
            {error ? (
              <p className="text-center text-xs font-medium text-rose-500">{error}</p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col items-stretch gap-3">
            <input
              id="master-pin-input"
              autoFocus
              inputMode="numeric"
              pattern="\d*"
              autoComplete="one-time-code"
              value={pin}
              onChange={(event) => onPinChange(event.target.value)}
              disabled={pinSubmitting}
              maxLength={PIN_LENGTH}
              aria-label="Master PIN"
              className="h-14 w-full rounded-2xl border border-zinc-200 bg-white px-4 text-center text-2xl font-semibold tracking-[0.5em] text-zinc-900 shadow-sm outline-none focus:border-zinc-400 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => {
                setMode("google");
                setPin("");
                setError("");
              }}
              className="inline-flex h-10 items-center justify-center rounded-full text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900"
            >
              ← Back to Google sign-in
            </button>
            {error ? (
              <p className="text-center text-xs font-medium text-rose-500">{error}</p>
            ) : null}
          </div>
        )}
      </StartupSplash>
    );
  }

  return <>{children}</>;
}

function GoogleGlyph() {
  return (
    <svg
      viewBox="0 0 18 18"
      aria-hidden="true"
      className="h-4 w-4"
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
