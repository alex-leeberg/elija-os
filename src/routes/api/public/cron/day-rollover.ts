/**
 * Day-rollover cleanup cron.
 *
 * Runs hourly. For every family with proactive_prep_enabled, sweeps any
 * uncompleted, unlocked planned_day_items on dates strictly before
 * "Elija yesterday" (where the day rolls over at 03:00 local) and
 * soft-deletes them so they don't clutter history or get wrongly carried
 * forward by the planner.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getElijaYesterdayIso } from "@/lib/planner/today";
import { rolloverStalePlannedItems } from "@/server/plannerSync.server";
import { withGoalRun } from "@/server/agentWatchdog.server";

export const Route = createFileRoute("/api/public/cron/day-rollover")({
  server: {
    handlers: {
      POST: async () => {
        const client = supabaseAdmin as any;

        const wrapped = await withGoalRun("day_rollover", async () => {
          const { data: settings, error: settingsError } = await client
            .from("family_settings")
            .select("family_id")
            .eq("is_deleted", false);
          if (settingsError) throw new Error(`settings-query-failed: ${settingsError.message}`);

          const cutoff = getElijaYesterdayIso();
          let totalSwept = 0;
          const errors: string[] = [];
          for (const s of (settings ?? []) as Array<{ family_id: string }>) {
            try {
              const { swept } = await rolloverStalePlannedItems(s.family_id, cutoff);
              totalSwept += swept;
            } catch (err) {
              errors.push(`${s.family_id}: ${err instanceof Error ? err.message : String(err)}`);
            }
          }
          if (errors.length > 0 && totalSwept === 0) {
            throw new Error(errors.join(" | ").slice(0, 500));
          }
          return { swept: totalSwept, cutoff, errors };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 1000) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
