/**
 * Linguistic Mirror — deprecated cron endpoint.
 *
 * Demoted from a per-minute polling cron to a deterministic DB trigger
 * (`_trg_linguistic_mirror` on `public.unified_messages`) as part of the
 * Agentic Heart Overhaul. The route remains as a no-op for any stale pg_cron
 * job that wasn't unscheduled yet, so it returns success without doing work.
 */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/cron/linguistic-mirror")({
  server: {
    handlers: {
      POST: async () =>
        Response.json({
          ok: true,
          deprecated: true,
          note: "Linguistic Mirror now runs as a DB trigger on unified_messages.",
        }),
    },
  },
});
