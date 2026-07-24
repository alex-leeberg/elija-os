/**
 * Agentic Watchdog cron — runs every minute.
 *
 * Scans every enabled, instrumented goal and decides whether to open or close
 * an alert based on consecutive_failures vs max_retries and last_run_at vs
 * expected_max_gap_seconds. Severity routing handled inside runWatchdogScan().
 */
import { createFileRoute } from "@tanstack/react-router";

import { runWatchdogScan, withGoalRun, type RichGoalResult } from "@/server/agentWatchdog.server";

type ScanResult = Awaited<ReturnType<typeof runWatchdogScan>>;

export const Route = createFileRoute("/api/public/cron/watchdog")({
  server: {
    handlers: {
      POST: async () => {
        // The watchdog instruments itself so the dashboard reflects its own
        // health. If this throws, the SQL canary still ticks independently.
        const wrapped = await withGoalRun<ScanResult>("watchdog", async (): Promise<RichGoalResult<ScanResult>> => {
          const scan = await runWatchdogScan();
          const warnings: string[] = [];
          if (scan.alertsOpened > 0) warnings.push(`${scan.alertsOpened} new alert(s) opened`);
          const summary = `scanned ${scan.scanned} goals · opened ${scan.alertsOpened} · closed ${scan.alertsClosed}`;
          const outcome =
            scan.alertsOpened > 0
              ? ("warning" as const)
              : scan.scanned === 0
                ? ("success_noop" as const)
                : ("success" as const);
          return { outcome, summary, warnings, result: scan };
        });

        if (!wrapped.ok) {
          return new Response(
            JSON.stringify({ ok: false, error: wrapped.error?.slice(0, 500) }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
