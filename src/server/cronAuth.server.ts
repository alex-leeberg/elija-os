/**
 * Wave 5.1 · Batch D — shared authentication for `/api/public/cron/*`.
 *
 * `/api/public/*` bypasses site auth by design (pg_cron and external
 * schedulers cannot carry a user session), so every destructive or
 * privileged cron endpoint must authenticate its caller itself.
 *
 * Accepted credential: the `x-cron-secret` request header, matched against
 *   1. `process.env.CRON_SECRET` (the deployment secret), or
 *   2. `agent_runtime_config.cron_secret` (the value the pg_cron job
 *      commands already interpolate — see `_wake_agent_event`).
 *
 * Both are accepted so the existing scheduler wiring keeps working while the
 * env secret stays the canonical value.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Constant-time-ish comparison (length-safe, no early exit on content). */
export function secretsMatch(provided: string | null, expected: string | null): boolean {
  if (!provided || !expected) return false;
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < provided.length; i += 1) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

/** Pure verdict builder — exported for unit tests. */
export function evaluateCronAuth(
  provided: string | null,
  candidates: Array<string | null | undefined>,
): { ok: boolean; status: number; error?: string } {
  const usable = candidates.filter((c): c is string => Boolean(c && c.length > 0));
  if (usable.length === 0) {
    return { ok: false, status: 503, error: "cron-secret-not-configured" };
  }
  if (usable.some((candidate) => secretsMatch(provided, candidate))) {
    return { ok: true, status: 200 };
  }
  return { ok: false, status: 401, error: "unauthorized" };
}

async function runtimeConfigSecret(): Promise<string | null> {
  try {
    const { data } = await (supabaseAdmin as unknown as {
      from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    })
      .from("agent_runtime_config")
      .select("cron_secret")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return (data?.cron_secret as string | undefined) ?? null;
  } catch {
    return null;
  }
}

/**
 * Returns `null` when the caller is authorised, otherwise the `Response`
 * the handler must return immediately.
 */
export async function assertCronCaller(request: Request): Promise<Response | null> {
  const provided = request.headers.get("x-cron-secret");
  const verdict = evaluateCronAuth(provided, [
    process.env.CRON_SECRET ?? null,
    await runtimeConfigSecret(),
  ]);
  if (verdict.ok) return null;
  return Response.json({ ok: false, error: verdict.error }, { status: verdict.status });
}
