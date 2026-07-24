/**
 * Client-side dev auth bypass.
 *
 * Activated when `isDevOrPreviewEnv() && ?devBypass=1` in the URL. Calls
 * the host-gated server fn to fetch the dev test parent's credentials,
 * then runs `signInWithPassword` to inject a real JWT (so RLS works
 * exactly as it would for a real user).
 *
 * Production hosts cannot trigger this — `isDevOrPreviewEnv()` short-
 * circuits, AND the server fn rejects production hosts, AND the
 * credentials table is service-role-only.
 */
import { supabase } from "@/integrations/supabase/client";
import { isDevOrPreviewEnv } from "@/lib/devOrPreviewEnv";
import { getDevTestParentCredentialsFn } from "@/lib/devSandbox/devTestParent.functions";

let inFlight: Promise<boolean> | null = null;

export function isDevBypassRequested(): boolean {
  if (typeof window === "undefined") return false;
  if (!isDevOrPreviewEnv()) return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get("devBypass") === "1";
  } catch {
    return false;
  }
}

/**
 * Idempotent. Returns true if a session was injected (or already present),
 * false if the bypass is inactive or failed.
 */
export async function maybeAutoSignInDevParent(): Promise<boolean> {
  if (!isDevBypassRequested()) return false;
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const { data: existing } = await supabase.auth.getSession();
      if (existing.session?.access_token) return true;

      const creds = await getDevTestParentCredentialsFn();
      if (!creds?.email || !creds?.password) return false;

      const { error } = await supabase.auth.signInWithPassword({
        email: creds.email,
        password: creds.password,
      });
      if (error) {
        // eslint-disable-next-line no-console
        console.warn("[devBypass] sign-in failed:", error.message);
        return false;
      }
      return true;
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn("[devBypass] error:", e);
      return false;
    } finally {
      // Allow retry on next route mount if it failed.
      setTimeout(() => {
        inFlight = null;
      }, 2000);
    }
  })();

  return inFlight;
}
