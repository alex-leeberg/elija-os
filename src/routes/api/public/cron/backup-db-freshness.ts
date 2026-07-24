/**
 * Backup Freshness Canary — Phase 6 (Trust but Verify).
 *
 * Runs every 6 hours. Fails (→ opens a watchdog alert) when there is no
 * record of a successful `backup_db` run in the last 25 hours. This kills
 * the silent 13-day failure mode permanently — even if `backup_db` itself
 * is silently dead (cron unregistered, Worker OOM, R2 creds rejected),
 * this canary still runs because it is a separate cron entry with a
 * completely independent code path.
 *
 * Detection logic (per family):
 *   - look up `agent_goals` row WHERE slug='backup_db'
 *   - if `last_run_at` is NULL or older than 25h → FAIL
 *   - if `last_status` is not 'success' → FAIL
 *
 * A FAIL throws inside `withGoalRun`, which the standard watchdog scan
 * picks up on its next tick and converts into a `critical` alert
 * (`severity_on_fail = 'critical'`, `max_retries = 0`).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  withGoalRun,
  type RichGoalResult,
} from "@/server/agentWatchdog.server";

const STALE_MS = 25 * 60 * 60 * 1000;

type FreshnessResult = {
  checkedFamilies: number;
  freshFamilies: number;
  staleFamilies: Array<{ familyId: string; lastRunAt: string | null; lastStatus: string | null }>;
};

async function runFreshnessCheck(): Promise<Response> {
  const wrapped = await withGoalRun<FreshnessResult>(
    "backup_db_freshness",
    async (): Promise<RichGoalResult<FreshnessResult>> => {
      const client = supabaseAdmin as any;
      const now = Date.now();

      const { data, error } = await client
        .from("agent_goals")
        .select("family_id, last_run_at, last_status")
        .eq("slug", "backup_db")
        .eq("enabled", true)
        .eq("is_deleted", false);
      if (error) throw new Error(`agent_goals lookup failed: ${error.message}`);

      const rows = (data ?? []) as Array<{
        family_id: string;
        last_run_at: string | null;
        last_status: string | null;
      }>;

      if (rows.length === 0) {
        return {
          outcome: "warning",
          summary: "no backup_db goal rows found",
          warnings: ["No family has backup_db enabled — backups disabled?"],
        };
      }

      const stale: FreshnessResult["staleFamilies"] = [];
      let fresh = 0;
      for (const g of rows) {
        const tsOk =
          !!g.last_run_at && now - new Date(g.last_run_at).getTime() < STALE_MS;
        const statusOk = g.last_status === "success";
        if (tsOk && statusOk) {
          fresh += 1;
        } else {
          stale.push({
            familyId: g.family_id,
            lastRunAt: g.last_run_at,
            lastStatus: g.last_status,
          });
        }
      }

      if (stale.length > 0) {
        throw new Error(
          `No fresh backup_db success in last 25h for ${stale.length}/${rows.length} family(ies). ` +
            `Most recent stale: lastRunAt=${stale[0].lastRunAt ?? "never"} status=${stale[0].lastStatus ?? "n/a"}`,
        );
      }

      return {
        outcome: "success",
        summary: `backup_db fresh for ${fresh}/${rows.length} family(ies) within 25h`,
        result: { checkedFamilies: rows.length, freshFamilies: fresh, staleFamilies: [] },
      };
    },
  );

  if (!wrapped.ok) {
    return Response.json(
      { ok: false, error: wrapped.error?.slice(0, 500) },
      { status: 500 },
    );
  }
  return Response.json({ ok: true, ...wrapped.result });
}

export const Route = createFileRoute("/api/public/cron/backup-db-freshness")({
  server: {
    handlers: {
      POST: async () => runFreshnessCheck(),
      GET: async () => runFreshnessCheck(),
    },
  },
});
