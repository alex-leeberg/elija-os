/**
 * Batch picture worker — woken by the database (`wake_symbol_batch`) once per
 * picture. Authenticated with the cron secret; runs exactly one step.
 */
import { createFileRoute } from "@tanstack/react-router";

import { assertCronCaller } from "@/server/cronAuth.server";

export const Route = createFileRoute("/api/public/cron/symbol-batch")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await assertCronCaller(request);
        if (denied) return denied;
        const body = (await request.json().catch(() => ({}))) as { jobId?: string };
        if (!body.jobId || !/^[0-9a-f-]{36}$/i.test(body.jobId)) {
          return Response.json({ error: "job-id-required" }, { status: 400 });
        }
        const { runSymbolBatchStep } = await import("@/server/symbolBatch.server");
        const result = await runSymbolBatchStep(body.jobId);
        return Response.json(result);
      },
    },
  },
});
