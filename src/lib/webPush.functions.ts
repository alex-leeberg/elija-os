/**
 * Web Push: client-callable server functions.
 *
 * `getVapidPublicKeyFn`  — surfaces the public key so the browser can pass
 *                          it to `pushManager.subscribe()`.
 * `subscribeWebPushFn`   — persists a new PushSubscription for the
 *                          authenticated user/family.
 * `unsubscribeWebPushFn` — marks the current endpoint as expired.
 * `getWebPushStatusFn`   — UI helper: does this user already have an active
 *                          subscription? (For the toggle's initial state.)
 *
 * NOTE: do NOT import `webPush.server.ts` here — that module reads service-
 * role secrets and must not transit the client/server boundary. Each
 * function below performs its own narrow DB call via the user-scoped client
 * provided by `requireSupabaseAuth`.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const SubscribeSchema = z.object({
  familyId: z.string().uuid(),
  endpoint: z.string().url().max(2000),
  p256dh: z.string().min(1).max(255),
  auth: z.string().min(1).max(255),
  userAgent: z.string().max(500).optional().nullable(),
});

export const getVapidPublicKeyFn = createServerFn({ method: "GET" }).handler(async () => {
  const key = process.env.VAPID_PUBLIC_KEY ?? null;
  return { publicKey: key };
});

export const subscribeWebPushFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => SubscribeSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Upsert by endpoint (unique). Bumps last_used_at, clears expired_at.
    const { error } = await supabase.from("web_push_subscriptions").upsert(
      {
        family_id: data.familyId,
        user_id: userId,
        endpoint: data.endpoint,
        p256dh: data.p256dh,
        auth: data.auth,
        user_agent: data.userAgent ?? null,
        last_used_at: new Date().toISOString(),
        expired_at: null,
      },
      { onConflict: "endpoint" },
    );
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const unsubscribeWebPushFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ endpoint: z.string().url().max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("web_push_subscriptions")
      .delete()
      .eq("endpoint", data.endpoint);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const getWebPushStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ familyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows } = await supabase
      .from("web_push_subscriptions")
      .select("endpoint, created_at")
      .eq("family_id", data.familyId)
      .eq("user_id", userId)
      .is("expired_at", null);
    return { subscriptions: (rows ?? []).length };
  });
