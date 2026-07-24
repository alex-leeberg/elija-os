/**
 * Heart-Rate stream heartbeat (replaces the legacy combined health monitor).
 *
 * Per-stream watchdog: confirms that *heart_rate* samples have arrived in the
 * last 20 minutes for every family with Apple Health ingest configured.
 * 20 min absorbs normal iOS BGAppRefreshTask deferral (5–15 min slips are
 * routine when the phone is locked / low-power / thermally throttled).
 *
 * Sibling watchdogs handle the sparse streams independently:
 *   - SpO2  → /api/public/cron/health-monitor-spo2  (6h window, daytime only)
 *   - Sleep → /api/public/cron/health-monitor-sleep (nightly check at 11:00)
 *
 * This route does NOT replicate the alarm-threshold logic in
 * biometricAlarms.server.ts — it is a liveness heartbeat, not a medical
 * decision.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { berlinMinutesOfDay } from "@/lib/time/berlinNow";
import { withGoalRun, type RichGoalResult } from "@/server/agentWatchdog.server";

type HrResult = {
  observedFamilies: number;
  configuredFamilies: number;
  stale: string[];
  skippedNight: string[];
};

/** Returns true between 21:00 (inclusive) and 07:00 (exclusive) Berlin time. */
function isBerlinNightWindow(at: Date = new Date()): boolean {
  const m = berlinMinutesOfDay(at);
  return m >= 21 * 60 || m < 7 * 60;
}

export const Route = createFileRoute("/api/public/cron/health-monitor")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun<HrResult>("health_monitoring_hr", async (): Promise<RichGoalResult<HrResult>> => {
          const client = supabaseAdmin as any;
          const since = new Date(Date.now() - 20 * 60_000).toISOString();
          const nightWindow = isBerlinNightWindow();

          const { data: hrType } = await client
            .from("health_metric_types")
            .select("id")
            .eq("key", "heart_rate")
            .maybeSingle();
          if (!hrType?.id) {
            return {
              outcome: "warning",
              summary: "heart_rate metric type not configured",
              warnings: ["heart_rate metric type missing in health_metric_types"],
            };
          }

          const { data: families } = await client
            .from("family_settings")
            .select("family_id, apple_health_token, nightly_hr_watchdog_enabled")
            .not("apple_health_token", "is", null)
            .eq("is_deleted", false);
          const famList = (families ?? []) as Array<{
            family_id: string;
            nightly_hr_watchdog_enabled: boolean | null;
          }>;

          if (famList.length === 0) {
            return {
              outcome: "success_noop",
              summary: "no families have apple_health_token configured",
            };
          }

          const stale: string[] = [];
          const skippedNight: string[] = [];
          let observed = 0;
          for (const s of famList) {
            if (nightWindow && !s.nightly_hr_watchdog_enabled) {
              skippedNight.push(s.family_id);
              continue;
            }
            const { count } = await client
              .from("health_observations")
              .select("id", { count: "exact", head: true })
              .eq("family_id", s.family_id)
              .eq("metric_type_id", hrType.id)
              .eq("is_deleted", false)
              .gte("observed_at", since);
            if ((count ?? 0) === 0) stale.push(s.family_id);
            else observed++;
          }

          const result: HrResult = {
            observedFamilies: observed,
            configuredFamilies: famList.length,
            stale,
            skippedNight,
          };

          if (skippedNight.length === famList.length) {
            return {
              outcome: "success_skipped",
              summary: `nightly mute (21:00–07:00 Berlin): skipped ${skippedNight.length}/${famList.length} families — Apple Watch typically in airplane mode`,
              result,
            };
          }

          if (stale.length > 0) {
            // Return outcome='warning' instead of throwing. A throw bubbles
            // out of withGoalRun → up through the route handler → into h3,
            // producing a raw 500 that:
            //   (a) pollutes Worker logs with one stack trace every 2 minutes,
            //       drowning the real SSR crashes we need to spot, and
            //   (b) gets reported as a route-level outage by the watchdog UI
            //       even though it is an expected business-logic alert.
            // The agent watchdog escalation path already handles `warning`
            // outcomes (SMS + dashboard), so alerting/retry semantics are
            // preserved — only the HTTP-level failure goes away.
            return {
              outcome: "warning",
              summary: `Heart-rate stream silent for ${stale.length}/${famList.length - skippedNight.length} active family(ies) in last 20min`,
              warnings: stale.map((id) => `stale_hr:${id}`),
              result,
            };
          }


          const checked = famList.length - skippedNight.length;
          const summary =
            skippedNight.length > 0
              ? `HR fresh for ${observed}/${checked} active families (${skippedNight.length} night-muted)`
              : `HR fresh for ${observed}/${famList.length} families (last 20min)`;
          return { outcome: "success", summary, result };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
