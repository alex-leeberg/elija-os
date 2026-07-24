/**
 * Phase 11 — Offline Snapshot Freshness watchdog.
 *
 * Every 30 minutes, walks every family that has the `offline_snapshot_freshness`
 * goal enabled and inspects `elija_devices.last_snapshot_at`. If a kid device
 * has not heartbeat'd a fresh snapshot in >24h, we *throw* so `withGoalRun`
 * records a failure — the existing watchdog scan then opens the alert and
 * notifies the Super-Admin via the standard SMS+web pipeline. No bespoke
 * dispatch path here; we lean on the SRE backbone we already trust.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";

const STALE_AFTER_HOURS = 24;

export const Route = createFileRoute("/api/public/cron/offline-snapshot-freshness")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("offline_snapshot_freshness", async () => {
          const client = supabaseAdmin as any;
          const { data: enabled } = await client
            .from("agent_goals")
            .select("family_id")
            .eq("slug", "offline_snapshot_freshness")
            .eq("enabled", true)
            .eq("is_deleted", false);
          const families = new Set(
            ((enabled ?? []) as Array<{ family_id: string }>).map((g) => g.family_id),
          );
          if (families.size === 0) return { checked: 0, stale: [], note: "all-disabled" };

          const cutoff = Date.now() - STALE_AFTER_HOURS * 3_600_000;
          const stale: Array<{ family_id: string; device_id: string; device_name: string; last_snapshot_at: string | null }> = [];
          let checked = 0;

          for (const familyId of families) {
            const { data: devices } = await client
              .from("elija_devices")
              .select("id, device_name, last_snapshot_at")
              .eq("family_id", familyId)
              .eq("is_deleted", false)
              .eq("is_active", true);
            const list = (devices ?? []) as Array<{
              id: string;
              device_name: string;
              last_snapshot_at: string | null;
            }>;
            checked += list.length;
            for (const d of list) {
              const ts = d.last_snapshot_at ? new Date(d.last_snapshot_at).getTime() : 0;
              if (!ts || ts < cutoff) {
                stale.push({
                  family_id: familyId,
                  device_id: d.id,
                  device_name: d.device_name,
                  last_snapshot_at: d.last_snapshot_at,
                });
              }
            }
          }

          if (stale.length > 0) {
            const summary = stale
              .map((s) => `${s.device_name} (last snapshot ${s.last_snapshot_at ?? "never"})`)
              .slice(0, 5)
              .join("; ");
            throw new Error(
              `${stale.length} kid device(s) with stale offline snapshot (>${STALE_AFTER_HOURS}h): ${summary}`,
            );
          }

          return { checked, stale: [] };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
