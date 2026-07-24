/**
 * Phase 3 — Direct Kid-UI nudge dispatcher.
 *
 * Runs every minute. Picks every `kid_ui_nudges` row whose `scheduled_for`
 * has passed and `dispatched_at IS NULL`, marks it dispatched, and bumps the
 * family's `bear_unread_at` so the realtime channel + Kid View pick it up.
 * Realtime is already enabled on the table (Phase 3 migration), so the actual
 * push to the Kid screen happens via the postgres_changes subscription.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";

export const Route = createFileRoute("/api/public/cron/kid-ui-nudges")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const wrapped = await withGoalRun("direct_kid_ui", async () => {
          const client = supabaseAdmin as any;
          const nowIso = new Date().toISOString();

          const { data: due } = await client
            .from("kid_ui_nudges")
            .select("id, family_id, payload")
            .lte("scheduled_for", nowIso)
            .is("dispatched_at", null)
            .eq("is_deleted", false)
            .limit(100);

          let dispatched = 0;
          const familiesTouched = new Set<string>();
          for (const n of (due ?? []) as Array<{ id: string; family_id: string }>) {
            const { error } = await client
              .from("kid_ui_nudges")
              .update({ dispatched_at: nowIso })
              .eq("id", n.id);
            if (!error) {
              dispatched++;
              familiesTouched.add(n.family_id);
            }
          }
          for (const familyId of familiesTouched) {
            await client
              .from("family_settings")
              .update({ bear_unread_at: nowIso })
              .eq("family_id", familyId);
          }
          return { dispatched, families: familiesTouched.size };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
