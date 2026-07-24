/**
 * Global TanStack Start configuration.
 *
 * Registers `attachSupabaseAuth` as a global `functionMiddleware` so that
 * every browser-initiated serverFn call carries the user's Supabase bearer
 * token. Without this, any serverFn protected by `requireSupabaseAuth`
 * (e.g. `sendParentPhoneVerificationFn`, `agentAlerts.functions.ts`) is
 * rejected server-side with 401 "Unauthorized: No authorization header
 * provided" — which the UI surfaces as the generic "Couldn't send the code"
 * error on the SMS verification button.
 */
import { createStart } from "@tanstack/react-start";

import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
}));
