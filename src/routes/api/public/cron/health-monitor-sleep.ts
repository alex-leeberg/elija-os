/**
 * Sleep stream heartbeat (nightly check at 11:00 Berlin).
 *
 * Confirms that at least one `sleep_phase` observation arrived between
 * yesterday 18:00 Berlin and today 11:00 Berlin. Runs hourly; only the
 * 11:00 Berlin tick performs the check (other hours no-op).
 *
 * Severity is `low` — sleep gaps are common (off-wrist, charging) and we
 * never want to SMS the PO at noon for "Elija didn't sleep on the watch".
 * Two consecutive silent nights will be caught by the agent_brain via
 * `sleep_circadian_signals_daily`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun, type RichGoalResult } from "@/server/agentWatchdog.server";

type SleepResult = { observedFamilies: number; configuredFamilies: number; stale: string[] };

/** Start of the "last sleep window" = yesterday 18:00 Berlin → now. */
function lastNightStartIso(now = new Date()): string {
  // 17 hours ago is a safe lower bound that always covers yesterday-18:00
  // regardless of when the daily cron fires (CET/CEST).
  return new Date(now.getTime() - 17 * 60 * 60_000).toISOString();
}

export const Route = createFileRoute("/api/public/cron/health-monitor-sleep")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun<SleepResult>("health_monitoring_sleep", async (): Promise<RichGoalResult<SleepResult>> => {
          // No Berlin-hour gate: pg_cron schedule (`0 11 * * *` UTC) already
          // guarantees a single daily fire. The previous `hour !== 11` gate
          // accidentally rejected every tick because 11:00 UTC = 13:00 Berlin
          // CEST, leaving the goal row with last_run_at = NULL forever.
          const client = supabaseAdmin as any;
          const since = lastNightStartIso();

          const { data: phaseType } = await client
            .from("health_metric_types")
            .select("id")
            .eq("key", "sleep_phase")
            .maybeSingle();
          if (!phaseType?.id) {
            return {
              outcome: "warning",
              summary: "sleep_phase metric type not configured",
              warnings: ["sleep_phase metric type missing in health_metric_types"],
            };
          }

          const { data: families } = await client
            .from("family_settings")
            .select("family_id, apple_health_token")
            .not("apple_health_token", "is", null)
            .eq("is_deleted", false);
          const famList = (families ?? []) as Array<{ family_id: string }>;

          if (famList.length === 0) {
            return {
              outcome: "success_noop",
              summary: "no families have apple_health_token configured",
            };
          }

          const stale: string[] = [];
          let observed = 0;
          for (const s of famList) {
            const { count } = await client
              .from("health_observations")
              .select("id", { count: "exact", head: true })
              .eq("family_id", s.family_id)
              .eq("metric_type_id", phaseType.id)
              .eq("is_deleted", false)
              .gte("observed_at", since);
            if ((count ?? 0) === 0) stale.push(s.family_id);
            else observed++;
          }

          if (stale.length > 0) {
            throw new Error(
              `No sleep data last night for ${stale.length}/${famList.length} family(ies): ${stale.slice(0, 3).join(", ")}`,
            );
          }
          return {
            outcome: "success",
            summary: `Sleep data present for ${observed}/${famList.length} families (since ${since.slice(0, 16)}Z)`,
            result: { observedFamilies: observed, configuredFamilies: famList.length, stale },
          };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
