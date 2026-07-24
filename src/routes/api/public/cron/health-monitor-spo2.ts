/**
 * SpO2 stream heartbeat (daytime-gated).
 *
 * SpO2 on Apple Watch requires the wearer to be still and only fires every
 * few hours. We only check during waking hours (Berlin 07:00–22:00) and
 * tolerate a 6-hour gap; outside that window we silently no-op so the
 * watchdog does not flap with "silent stream" alerts overnight.
 *
 * Cron: hourly (`0 * * * *`) — the route gates itself by Berlin hour.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun, type RichGoalResult } from "@/server/agentWatchdog.server";

type Spo2Result = { observedFamilies: number; configuredFamilies: number; stale: string[]; berlinHour: number };

function berlinHour(now = new Date()): number {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    hour12: false,
  });
  const h = fmt.formatToParts(now).find((p) => p.type === "hour")?.value;
  return h ? Number(h) % 24 : now.getUTCHours();
}

export const Route = createFileRoute("/api/public/cron/health-monitor-spo2")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun<Spo2Result>("health_monitoring_spo2", async (): Promise<RichGoalResult<Spo2Result>> => {
          const hour = berlinHour();
          if (hour < 7 || hour >= 22) {
            return {
              outcome: "success_skipped",
              summary: `outside waking hours (Berlin ${hour}:00, gate 07:00–22:00)`,
            };
          }

          const client = supabaseAdmin as any;
          const since = new Date(Date.now() - 6 * 60 * 60_000).toISOString();

          const { data: spo2Type } = await client
            .from("health_metric_types")
            .select("id")
            .eq("key", "spo2")
            .maybeSingle();
          if (!spo2Type?.id) {
            return {
              outcome: "warning",
              summary: "spo2 metric type not configured",
              warnings: ["spo2 metric type missing in health_metric_types"],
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
              .eq("metric_type_id", spo2Type.id)
              .eq("is_deleted", false)
              .gte("observed_at", since);
            if ((count ?? 0) === 0) stale.push(s.family_id);
            else observed++;
          }

          if (stale.length > 0) {
            throw new Error(
              `SpO2 stream silent for ${stale.length}/${famList.length} family(ies) in last 6h (Berlin ${hour}:00): ${stale.slice(0, 3).join(", ")}`,
            );
          }
          return {
            outcome: "success",
            summary: `SpO2 fresh for ${observed}/${famList.length} families (Berlin ${hour}:00, 6h window)`,
            result: { observedFamilies: observed, configuredFamilies: famList.length, stale, berlinHour: hour },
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
