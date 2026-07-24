/**
 * Phase 8.3 / Phase 9 — Nightly memory builder cron endpoint.
 *
 * Switched from `buildMemoryBatch()` (30-day re-embed of everything) to
 * `buildMemoryDelta()` (incremental — only new/changed rows since the last
 * sync cursor). Module enable / Master-Pause / per-family budget gating
 * happens inside `buildMemoryDelta`.
 */
import { createFileRoute } from "@tanstack/react-router";

import { buildMemoryDelta } from "@/server/memory.server";
import { withGoalRun } from "@/server/agentWatchdog.server";

export const Route = createFileRoute("/api/public/cron/build-memory")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("memory_consolidation", async () =>
          buildMemoryDelta(),
        );

        if (!wrapped.ok) {
          return Response.json(
            { ok: false, error: wrapped.error?.slice(0, 1000) },
            { status: 500 },
          );
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
