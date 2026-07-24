/**
 * Phase 8.5 — Google Drive OCR polling cron endpoint.
 * Wrapped with withGoalRun("drive_inbox_ocr") for watchdog observability.
 */
import { createFileRoute } from "@tanstack/react-router";

import { pollAllFamilies } from "@/server/ocr.server";
import { withGoalRun } from "@/server/agentWatchdog.server";

export const Route = createFileRoute("/api/public/cron/drive-poll")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let limitPerFamily = 10;
        try {
          const body = (await request.json().catch(() => ({}))) as { limitPerFamily?: number };
          if (
            typeof body?.limitPerFamily === "number" &&
            body.limitPerFamily > 0 &&
            body.limitPerFamily <= 50
          ) {
            limitPerFamily = Math.floor(body.limitPerFamily);
          }
        } catch {
          /* ignore */
        }

        const wrapped = await withGoalRun("drive_inbox_ocr", async () =>
          pollAllFamilies({ limitPerFamily }),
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
