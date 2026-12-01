/**
 * OnboardingGuard — keeps a paying family out of the app until the guided
 * setup is finished.
 *
 * Only `guided` is redirected. `parked` (account without purchase) must stay in
 * the admin shell, because that is where the pricing funnel lives; sending it to
 * /welcome would break the signup path.
 *
 * Scope on purpose: this guard sits in the admin shell only. Kid View, the
 * planner surface and Talker stay ungated — a child's screen must never be
 * hijacked by a parent's paperwork.
 *
 * Once a session is known to be free, the answer is cached for that session:
 * the check is a redirect gate, not live data, and re-asking on every admin
 * mount only costs a round trip.
 *
 * Fail-open by design: if the check itself fails, the app renders. A backend
 * hiccup must never lock a customer out of their own household.
 */
import { useEffect, useState, type ReactNode } from "react";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getOnboardingStateFn } from "@/server/onboarding.functions";
import { shouldRedirectToWelcome } from "@elija-os/core/onboarding/onboardingGate";

const CACHE_KEY = "elija.onboarding.gate.free";

function cachedFree(): boolean {
  try {
    return window.sessionStorage.getItem(CACHE_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberFree() {
  try {
    window.sessionStorage.setItem(CACHE_KEY, "1");
  } catch {
    /* private mode: just ask again next mount */
  }
}

export function OnboardingGuard({ children }: { children: ReactNode }) {
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    if (cachedFree()) return;
    let cancelled = false;
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken || cancelled) return;
        const state = await getOnboardingStateFn({ data: { accessToken } });
        if (cancelled) return;
        if (
          state.mode === "guided" &&
          shouldRedirectToWelcome("guided", window.location.pathname)
        ) {
          setRedirecting(true);
          window.location.assign("/welcome");
          return;
        }
        if (state.mode !== "guided") rememberFree();
      } catch {
        /* fail open */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (redirecting) return null;
  return <>{children}</>;
}
