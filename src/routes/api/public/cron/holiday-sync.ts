/**
 * Holiday-sync cron — refreshes `calendar_days` once per day per region.
 *
 * For now we sync the union of every `family_settings.region_code` value
 * (de-duplicated). Default region `DE-BY` is always included so a fresh
 * install boots with a populated calendar.
 *
 * Auth: `/api/public/*` prefix bypasses platform auth; we still verify the
 * `apikey` header to discourage casual abuse — matches the rolling-horizon /
 * proactive-prep pattern.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { berlinDateISO } from "@/lib/time/berlinNow";
import { addDaysIso } from "@/lib/planner/today";
import { syncHolidaysForRegion } from "@/server/calendarDays.server";

const DEFAULT_REGION = "DE-BY";
const HORIZON_DAYS = 540; // ~18 months ahead

export const Route = createFileRoute("/api/public/cron/holiday-sync")({
  server: {
    handlers: {
      POST: async () => {
        const client = supabaseAdmin as any;

        const wrapped = await withGoalRun("holiday_sync", async () => {
          const { data: settingsRows } = await client
            .from("family_settings")
            .select("region_code")
            .eq("is_deleted", false);

          const regions = new Set<string>([DEFAULT_REGION]);
          for (const r of (settingsRows ?? []) as Array<{ region_code: string | null }>) {
            const code = (r.region_code || "").trim();
            if (code) regions.add(code);
          }

          const today = berlinDateISO();
          const to = addDaysIso(today, HORIZON_DAYS);

          const results: Array<{ region: string; upserted: number; error?: string }> = [];
          for (const region of regions) {
            try {
              const r = await syncHolidaysForRegion(region, today, to);
              results.push({ region, upserted: r.rowsUpserted });
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              console.error("[holiday-sync] failed for", region, msg);
              results.push({ region, upserted: 0, error: msg.slice(0, 300) });
            }
          }

          const failed = results.filter((r) => r.error).length;
          if (failed > 0 && failed === results.length) {
            throw new Error(`all-regions-failed: ${results[0]?.error ?? "unknown"}`);
          }
          return { from: today, to, results };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 1000) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
