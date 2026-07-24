/**
 * Dev-only seed endpoint. Triple-gated:
 *   1. Path is under /api/public/dev/ — typically excluded by infra.
 *   2. Host gate: rejects production hostnames with 404.
 *   3. Underlying table has deny-all RLS; only service role can read.
 *
 * GET and POST both work (idempotent).
 */
import { createFileRoute } from "@tanstack/react-router";

import { ensureDevTestParent } from "@/server/devTestParent.server";
import { isDevSandboxHost } from "@/lib/devSandbox/devSandboxConstants";

async function handler({ request }: { request: Request }) {
  const host = new URL(request.url).hostname;
  if (!isDevSandboxHost(host)) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const creds = await ensureDevTestParent();
    // Never return the password over the wire — only confirmation.
    return Response.json({
      ok: true,
      email: creds.email,
      userId: creds.userId,
      familyId: creds.familyId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/public/dev/seed-test-parent")({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
