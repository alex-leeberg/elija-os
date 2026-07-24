/**
 * Phase 9.2 — Proactive Bear-Brother heartbeat endpoint.
 * Triggered by pg_cron (scheduled) or DB triggers (event).
 * Secured by `x-cron-secret` header.
 */
import { createFileRoute } from "@tanstack/react-router";

import { runHeartbeat, runHeartbeatForAllFamilies } from "@/server/agentBrain.server";

export const Route = createFileRoute("/api/public/agent/think")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.CRON_SECRET;
        if (!secret) {
          return new Response(
            JSON.stringify({ ok: false, error: "CRON_SECRET not configured" }),
            { status: 503, headers: { "Content-Type": "application/json" } },
          );
        }
        const provided = request.headers.get("x-cron-secret");
        if (!provided || provided !== secret) {
          return new Response(
            JSON.stringify({ ok: false, error: "unauthorized" }),
            { status: 401, headers: { "Content-Type": "application/json" } },
          );
        }

        let body: {
          familyId?: string;
          trigger?: "scheduled" | "event" | "manual";
          eventType?: string;
          eventPayload?: Record<string, unknown>;
        } = {};
        try {
          body = (await request.json().catch(() => ({}))) as typeof body;
        } catch {
          /* ignore */
        }

        const trigger = body.trigger ?? "scheduled";

        // No familyId → fan out to all families (used by global pg_cron)
        if (!body.familyId) {
          const result = await runHeartbeatForAllFamilies(trigger);
          return new Response(JSON.stringify({ ok: true, ...result }), {
            headers: { "Content-Type": "application/json" },
          });
        }

        const result = await runHeartbeat({
          familyId: body.familyId,
          trigger,
          eventType: body.eventType ?? null,
          eventPayload: body.eventPayload ?? null,
        });
        return new Response(JSON.stringify(result), {
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
