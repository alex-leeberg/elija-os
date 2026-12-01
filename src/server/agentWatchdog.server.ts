/**
 * Agentic Watchdog — Phase 1 (SRE-grade).
 *
 * Provides:
 *   - withGoalRun(slug, fn): instruments a cron handler. Records started/success/
 *     failed runs, increments consecutive_failures on error, resets on success,
 *     updates last_run_at / last_status / last_error / next_run_at.
 *   - runWatchdogScan(): scans every enabled goal, opens an alert if it's failed
 *     beyond max_retries OR has missed its expected_max_gap_seconds, and routes
 *     the alert by severity (low=web only, medium=SMS after retries exhausted,
 *     critical=immediate SMS bypass). Auto-closes alerts on next success.
 *   - buildLovablePrompt(): generates a copy-paste-ready prompt snippet that the
 *     PO can hand back to Lovable for fast remediation.
 *
 * SECURITY: server-only — uses the service-role admin client. Never import
 * from client code.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isSandboxBlocked } from "@/lib/demo/sandboxPolicy";
import { failureDetailRows, planGoalFanout } from "@elija-os/core/agent/goalFanout";

/**
 * Authoritative allowlist of tenants that may run background agents.
 * Backed by the SQL rule `public.operational_family_ids()` so the worker and
 * the database can never disagree about what counts as a real tenant.
 *
 * Fail-closed: if the lookup errors we return an empty set, which suppresses
 * telemetry instead of storming a database that is already unhappy.
 */
async function loadOperationalFamilyIds(client: any): Promise<Set<string>> {
  try {
    const { data, error } = await client.rpc("operational_family_ids");
    if (error) return new Set<string>();
    const ids = (data ?? []) as Array<string | { operational_family_ids?: string }>;
    return new Set(
      ids
        .map((row) => (typeof row === "string" ? row : row?.operational_family_ids))
        .filter((v): v is string => typeof v === "string"),
    );
  } catch {
    return new Set<string>();
  }
}


type Severity = "low" | "medium" | "critical";

const TWILIO_GATEWAY = "https://connector-gateway.lovable.dev/twilio";
const PUBLISHED_HOST = "https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app";

/* ------------------------------------------------------------------ */
/* withGoalRun — wrap a cron handler                                   */
/* ------------------------------------------------------------------ */

/**
 * Outcome enum — supersedes the binary `status` so the UI can distinguish:
 *   - success          : the handler did real, useful work
 *   - success_skipped  : intentionally skipped (e.g. outside time window, opt-out)
 *   - success_noop     : nothing to do this tick (e.g. idempotent claim already taken)
 *   - warning          : ran but something deserves human attention (no goal row,
 *                        partial post, missing config) — does NOT trip retries
 *   - failed           : threw — counts toward consecutive_failures
 */
export type GoalOutcome = "success" | "success_skipped" | "success_noop" | "warning" | "failed";

/**
 * Rich return shape from a handler. Plain T is still accepted for
 * backwards-compat (treated as outcome='success').
 */
export type RichGoalResult<T> = {
  outcome: GoalOutcome;
  summary: string;
  warnings?: string[];
  result?: T;
};

export type GoalRunResult<T> = {
  ok: boolean;
  result?: T;
  error?: string;
  outcome: GoalOutcome;
  summary: string | null;
  warnings: string[];
};

function isRich<T>(v: unknown): v is RichGoalResult<T> {
  return !!v && typeof v === "object" && "outcome" in (v as Record<string, unknown>) && "summary" in (v as Record<string, unknown>);
}

/**
 * Wraps a cron handler invocation. For every (family, slug) it records a run
 * row, updates the rollup on agent_goals, and surfaces the original return
 * value or error. The watchdog scan reads these rollups to decide alerts.
 *
 * Handlers may return a plain value (treated as `outcome='success'`) OR a
 * `RichGoalResult` that distinguishes skipped / noop / warning runs — so the
 * dashboard can show "⚪️ Leerlauf (outside waking hours)" instead of a
 * confusing green "success" that masks silent failures.
 */
export async function withGoalRun<T>(
  slug: string,
  fn: () => Promise<T | RichGoalResult<T>>,
): Promise<GoalRunResult<T>> {
  const client = supabaseAdmin as any;
  const startedAt = new Date();

  const { data: goals } = await client
    .from("agent_goals")
    .select("id, family_id, schedule_cron")
    .eq("slug", slug)
    .eq("enabled", true)
    .eq("is_deleted", false);

  const rawGoalRows = (goals ?? []) as Array<{ id: string; family_id: string; schedule_cron: string | null }>;

  // Only real (operational) tenants get run telemetry. Demo/sandbox/test
  // tenants inherit goal rows from a DB trigger; instrumenting them once
  // amplified a single cron tick into hundreds of writes.
  //
  // Telemetry is O(1): one aggregate run row per tick regardless of how many
  // tenants a slug covers. Per-tenant rows are written only when the tick
  // FAILS, so incidents stay diagnosable without a write storm.
  const operationalIds = await loadOperationalFamilyIds(client);
  const plan = planGoalFanout(rawGoalRows, operationalIds);
  const goalRows = plan.rows;
  const fanoutWarnings: string[] = [];
  if (plan.ceilingExceeded) {
    fanoutWarnings.push(
      `slug=${slug} covers ${plan.tenantCount} tenants — per-tenant failure detail suppressed (aggregate still recorded)`,
    );
  }
  if (plan.skippedSynthetic > 0) {
    fanoutWarnings.push(`skipped ${plan.skippedSynthetic} non-operational tenant(s)`);
  }


  // Diagnostic: a route that wraps `withGoalRun` but has no corresponding
  // enabled goal row is a silent black hole (the cron runs, nobody is
  // counting). Surface it as a top-level warning so the watchdog UI shows
  // a chip instead of crickets.
  const noGoalRowWarning =
    rawGoalRows.length === 0 ? `no enabled agent_goals row for slug=${slug}` : null;


  // One "started" row up front, anchored to the first operational tenant, so a
  // crash mid-handler is still visible.
  let aggregateRunId: string | null = null;
  if (plan.anchor) {
    const { data: inserted } = await client
      .from("agent_goal_runs")
      .insert({
        goal_id: plan.anchor.id,
        family_id: plan.anchor.family_id,
        status: "started",
        payload_summary: { aggregate: true, tenant_count: plan.tenantCount },
      })
      .select("id")
      .single();
    aggregateRunId = (inserted?.id as string | undefined) ?? null;
    await client
      .from("agent_goals")
      .update({ last_status: "running", last_run_outcome: "running" })
      .in("id", goalRows.map((g) => g.id));
  }

  let raw: T | RichGoalResult<T> | undefined;
  let errorMsg: string | null = null;
  try {
    raw = await fn();
  } catch (err: any) {
    errorMsg = err?.stack ?? err?.message ?? String(err);
  }

  const finishedAt = new Date();
  const durationMs = finishedAt.getTime() - startedAt.getTime();

  // Decode rich vs plain.
  let outcome: GoalOutcome;
  let summary: string;
  let warnings: string[] = [];
  let unwrapped: T | undefined;

  if (errorMsg) {
    outcome = "failed";
    summary = errorMsg.split("\n")[0]!.slice(0, 240);
  } else if (isRich<T>(raw)) {
    outcome = raw.outcome;
    summary = (raw.summary ?? "").slice(0, 600);
    warnings = (raw.warnings ?? []).slice(0, 8);
    unwrapped = raw.result;
  } else {
    outcome = "success";
    summary = raw === undefined ? "ok" : safeOneLineSummary(raw);
    unwrapped = raw as T;
  }
  if (fanoutWarnings.length > 0) {
    warnings.push(...fanoutWarnings);
  }
  if (noGoalRowWarning) {
    warnings.push(noGoalRowWarning);

    if (outcome === "success") outcome = "warning";
  }

  const dbStatus = outcome === "failed" ? "failed" : "success";

  // 1) Close the single aggregate run row.
  if (aggregateRunId) {
    await client
      .from("agent_goal_runs")
      .update({
        finished_at: finishedAt.toISOString(),
        status: dbStatus,
        duration_ms: durationMs,
        error: errorMsg ? errorMsg.slice(0, 4000) : null,
        outcome,
        summary:
          plan.tenantCount > 1 ? `[${plan.tenantCount} tenants] ${summary}`.slice(0, 600) : summary,
        warnings,
        payload_summary: { aggregate: true, tenant_count: plan.tenantCount },
      })
      .eq("id", aggregateRunId);
  }

  // 2) Per-tenant detail rows ONLY on failure, and only up to the sanity
  //    ceiling. Success ticks stay O(1).
  if (errorMsg) {
    const detail = failureDetailRows(plan).filter((g) => g.id !== plan.anchor?.id);
    if (detail.length > 0) {
      await client.from("agent_goal_runs").insert(
        detail.map((g) => ({
          goal_id: g.id,
          family_id: g.family_id,
          started_at: startedAt.toISOString(),
          finished_at: finishedAt.toISOString(),
          status: "failed",
          duration_ms: durationMs,
          error: errorMsg!.slice(0, 4000),
          outcome,
          summary,
          warnings,
        })),
      );
    }
  }

  // 3) Roll up `agent_goals` for every operational tenant in ONE statement, so
  //    bookkeeping cost does not grow with the number of families.
  if (goalRows.length > 0) {
    await client.rpc("agent_goal_rollup", {
      _goal_ids: goalRows.map((g) => g.id),
      _status: dbStatus,
      _outcome: errorMsg ? "failed" : outcome,
      _summary: summary,
      _warnings: warnings,
      _error: errorMsg ?? null,
      _duration_ms: durationMs,
    });
  }

  return errorMsg
    ? { ok: false, error: errorMsg, outcome, summary, warnings }
    : { ok: true, result: unwrapped as T, outcome, summary, warnings };
}

function safeOneLineSummary(v: unknown): string {
  try {
    if (v === null) return "ok";
    if (typeof v === "string") return v.slice(0, 240);
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    const parts: string[] = [];
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (val === undefined || val === null) continue;
      if (typeof val === "object") continue;
      parts.push(`${k}=${val}`);
      if (parts.length >= 6) break;
    }
    return parts.join(" ").slice(0, 240) || "ok";
  } catch {
    return "ok";
  }
}

/* ------------------------------------------------------------------ */
/* SMS dispatch (via Twilio gateway)                                  */
/* ------------------------------------------------------------------ */

async function sendSms(
  to: string,
  from: string | null,
  body: string,
): Promise<{ ok: boolean; sid: string | null }> {
  const lovableKey = process.env.LOVABLE_API_KEY;
  const twilioKey = process.env.TWILIO_API_KEY;
  const fromNumber = from ?? process.env.TWILIO_FROM_NUMBER ?? null;
  if (!lovableKey || !twilioKey || !fromNumber) return { ok: false, sid: null };
  try {
    const res = await fetch(`${TWILIO_GATEWAY}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": twilioKey,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: to, From: fromNumber, Body: body.slice(0, 1500) }),
    });
    if (!res.ok) return { ok: false, sid: null };
    const data = (await res.json().catch(() => ({}))) as { sid?: string };
    return { ok: true, sid: data?.sid ?? null };
  } catch {
    return { ok: false, sid: null };
  }
}

/* ------------------------------------------------------------------ */
/* Lovable-prompt generator (PO's brilliant idea)                     */
/* ------------------------------------------------------------------ */

export function buildLovablePrompt(input: {
  goalSlug: string;
  goalTitle: string;
  ownerRoute: string | null;
  error: string | null;
  kind: "failure" | "missed_schedule" | "watchdog_dead" | "offline_snapshot_stale";
  consecutiveFailures: number;
}): string {
  const errSnippet = (input.error ?? "(no error captured — handler never reported back)")
    .split("\n")
    .slice(0, 6)
    .join("\n");
  const route = input.ownerRoute ?? "(no route — see agent_goals.owner_route)";
  const what =
    input.kind === "missed_schedule"
      ? `did not fire on schedule (gap exceeded). Consecutive failures: ${input.consecutiveFailures}.`
      : input.kind === "watchdog_dead"
        ? `the Watchdog itself appears stale relative to its SQL canary.`
        : input.kind === "offline_snapshot_stale"
          ? `detected one or more kid devices with a stale offline snapshot (>24h since last heartbeat). The handler ran fine — the device just hasn't phoned home.`
          : `failed ${input.consecutiveFailures}× in a row.`;

  return [
    `Hello Lovable, the Agent Goal "${input.goalTitle}" (slug: \`${input.goalSlug}\`) ${what}`,
    `Owner route: \`${route}\``,
    `Last error:`,
    "```",
    errSnippet,
    "```",
    `Please investigate the root cause, fix the handler (or the cron registration / secret if it never reached the route), and report back. Do not silence the watchdog — fix the underlying issue.`,
  ].join("\n");
}

/* ------------------------------------------------------------------ */
/* Watchdog scan                                                      */
/* ------------------------------------------------------------------ */

type GoalRow = {
  id: string;
  family_id: string;
  slug: string;
  title: string;
  category: string;
  severity_on_fail: Severity;
  enabled: boolean;
  schedule_cron: string | null;
  expected_max_gap_seconds: number | null;
  max_retries: number;
  consecutive_failures: number;
  last_status: string | null;
  last_error: string | null;
  last_run_at: string | null;
  owner_route: string | null;
  created_at: string | null;
};

export async function runWatchdogScan(): Promise<{
  scanned: number;
  alertsOpened: number;
  alertsClosed: number;
}> {
  const client = supabaseAdmin as any;
  const now = Date.now();

  const { data: goals } = await client
    .from("agent_goals")
    .select(
      "id, family_id, slug, title, category, severity_on_fail, enabled, schedule_cron, expected_max_gap_seconds, max_retries, consecutive_failures, last_status, last_error, last_run_at, owner_route, created_at",
    )
    .eq("enabled", true)
    .eq("is_deleted", false)
    .neq("category", "roadmap");

  // Synthetic tenants (demo sandbox, onboarding template, automated tests)
  // must never open alerts or trigger escalation SMS.
  const scanOperationalIds = await loadOperationalFamilyIds(client);
  const rows = ((goals ?? []) as GoalRow[]).filter((r) => scanOperationalIds.has(r.family_id));


  // Self-check: if the worker watchdog last_run_at is older than the SQL canary
  // by >5 min, open a watchdog_dead alert. (This block runs from inside the
  // worker watchdog so reaching this code already proves it's NOT dead this
  // minute — but the check still catches the case "dead for 30m, just woke up".)
  const watchdog = rows.find((r) => r.slug === "watchdog");
  const canary = rows.find((r) => r.slug === "watchdog_canary_sql");
  if (watchdog && canary && watchdog.last_run_at && canary.last_run_at) {
    const lag = new Date(canary.last_run_at).getTime() - new Date(watchdog.last_run_at).getTime();
    if (lag > 5 * 60_000) {
      await openOrUpdateAlert(watchdog, "watchdog_dead", `Watchdog stale by ${Math.round(lag / 60000)}min vs SQL canary.`);
    }
  }

  let opened = 0;
  let closed = 0;

  for (const g of rows) {
    if (g.slug === "watchdog" || g.slug === "watchdog_canary_sql") continue;

    const failedTooMuch = g.last_status === "failed" && g.consecutive_failures > g.max_retries;
    // Reference timestamp: when the goal last ran, or — if it has never run —
    // when it was created. This closes the "never-ran" blind spot: a goal that
    // is enabled and wrapped but whose handler is dark (cron not registered,
    // wrong host, missing secret) used to stay invisible forever; now it
    // alerts as soon as it is older than its expected_max_gap_seconds.
    const referenceTs = g.last_run_at ?? g.created_at;
    const missedSchedule =
      g.expected_max_gap_seconds !== null &&
      referenceTs !== null &&
      now - new Date(referenceTs).getTime() > g.expected_max_gap_seconds * 1000;
    if (failedTooMuch || missedSchedule) {
      // Discriminator: the offline_snapshot_freshness handler is unique in
      // that a "failure" actually means "a kid device went stale" — not that
      // the handler itself is broken. Surface it as its own kind so the SRE
      // dashboard / SMS body can show the right playbook.
      const kind: "failure" | "missed_schedule" | "offline_snapshot_stale" =
        failedTooMuch && g.slug === "offline_snapshot_freshness"
          ? "offline_snapshot_stale"
          : failedTooMuch
            ? "failure"
            : "missed_schedule";
      const o = await openOrUpdateAlert(g, kind, g.last_error);
      if (o) opened++;
    } else if (g.last_status === "success") {
      const c = await closeOpenAlerts(g.id);
      closed += c;
    }
  }

  // Self-close: if the worker watchdog ran successfully (we are inside it now),
  // close any open `watchdog_dead` alerts the SQL canary opened while we were
  // down. Without this, canary-opened alerts never auto-clear because their
  // goal_id is the watchdog row itself and the normal closeOpenAlerts path
  // already runs above — but only AFTER the worker's own row is updated to
  // last_status='success'. We still call it explicitly here for the watchdog
  // slug to make the recovery path obvious and resilient to ordering changes.
  if (watchdog) {
    const c = await closeOpenAlerts(watchdog.id);
    closed += c;
  }

  return { scanned: rows.length, alertsOpened: opened, alertsClosed: closed };
}

async function openOrUpdateAlert(
  g: GoalRow,
  kind: "failure" | "missed_schedule" | "watchdog_dead" | "offline_snapshot_stale",
  error: string | null,
): Promise<boolean> {
  const client = supabaseAdmin as any;

  // Suppress duplicates while the alert is still open.
  const { data: existing } = await client
    .from("agent_goal_alerts")
    .select("id, dispatched_to")
    .eq("goal_id", g.id)
    .is("closed_at", null)
    .maybeSingle();
  if (existing?.id) return false;

  // Honor snooze: if the most recent CLOSED alert for this goal was snoozed
  // and the snooze hasn't expired, don't re-page. Critical alarm fatigue
  // protection — the super-admin already acknowledged this is being worked on.
  const { data: lastClosed } = await client
    .from("agent_goal_alerts")
    .select("metadata, closed_at")
    .eq("goal_id", g.id)
    .not("closed_at", "is", null)
    .order("closed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const snoozedUntil = (lastClosed?.metadata as { snoozed_until?: string } | null)?.snoozed_until;
  if (snoozedUntil && new Date(snoozedUntil).getTime() > Date.now()) return false;

  const severity = g.severity_on_fail;
  // Channel routing per SRE spec:
  //   low      -> web only
  //   medium   -> web + SMS (only reached this code AFTER max_retries exhausted)
  //   critical -> web + SMS immediately
  const channel: "web" | "sms" | "both" =
    severity === "low" ? "web" : "both";

  const lovablePrompt = buildLovablePrompt({
    goalSlug: g.slug,
    goalTitle: g.title,
    ownerRoute: g.owner_route,
    error,
    kind,
    consecutiveFailures: g.consecutive_failures,
  });

  // Insert the alert first so we can attach SMS sids back to it.
  const { data: alert } = await client
    .from("agent_goal_alerts")
    .insert({
      goal_id: g.id,
      family_id: g.family_id,
      kind,
      severity,
      channel,
      error: error?.slice(0, 2000) ?? null,
      consecutive_failures_at_open: g.consecutive_failures,
      lovable_prompt: lovablePrompt,
    })
    .select("id")
    .single();
  const alertId = alert?.id as string | undefined;
  if (!alertId) return false;

  // ---- Web dispatch: target the Super-Admin only -------------------------
  const { data: family } = await client
    .from("families")
    .select("created_by")
    .eq("id", g.family_id)
    .maybeSingle();
  const superAdminId = (family as { created_by: string | null } | null)?.created_by ?? null;

  await client
    .from("family_settings")
    .update({ bear_unread_at: new Date().toISOString() })
    .eq("family_id", g.family_id);

  const webBody = [
    `🚨 Goal "${g.title}" — ${kind.replace("_", " ")} (severity: ${severity}).`,
    error ? `Error: ${error.slice(0, 240)}` : "",
    "",
    "Open the Agent Dashboard for details. Lovable prompt:",
    "",
    lovablePrompt,
  ]
    .filter(Boolean)
    .join("\n");

  await client.from("unified_messages").insert({
    family_id: g.family_id,
    user_id: superAdminId,
    sender_type: "ai",
    source: "web",
    body: webBody,
    // CRITICAL: classify SRE alerts so they are NEVER pulled into the
    // Bear AI history (which fetches `conversation` + `command`
    // only). Hallucination-safe — see Phase 4 of the pre-launch epic.
    message_class: "system_ack",
    metadata: {
      kind: "watchdog_alert",
      goal_slug: g.slug,
      goal_id: g.id,
      alert_id: alertId,
      severity,
      audience: "super_admin",
      audience_user_id: superAdminId,
    },
  });

  // ---- SMS dispatch (medium + critical only) -----------------------------
  // SRE policy: technical alerts route ONLY to the family Super-Admin
  // (= the user who created the family). Co-parents/caregivers should not
  // be paged for backend issues they can't fix.
  const sids: string[] = [];
  const dispatched: Array<{ user_id: string | null; phone: string }> = [];
  if (channel === "both") {
    const { data: family } = await client
      .from("families")
      .select("created_by")
      .eq("id", g.family_id)
      .maybeSingle();
    const superAdminId = (family as { created_by: string | null } | null)?.created_by ?? null;
    if (superAdminId) {
      const { data: phones } = await client
        .from("parent_phone_links")
        .select("user_id, phone_e164, twilio_number")
        .eq("family_id", g.family_id)
        .eq("user_id", superAdminId)
        .eq("is_deleted", false);
      const list = (phones ?? []) as Array<{
        user_id: string | null;
        phone_e164: string;
        twilio_number: string | null;
      }>;
      // Tight SMS body — full prompt is in the web alert.
      const smsBody = `🚨 Medo Watchdog: "${g.title}" ${kind.replace("_", " ")} (${severity}). Open the app for the Lovable fix-prompt.`;
      for (const p of list) {
        if (isSandboxBlocked(g.family_id, "sms-send")) break;
        const r = await sendSms(p.phone_e164, p.twilio_number, smsBody);
        if (r.ok) {
          if (r.sid) sids.push(r.sid);
          dispatched.push({ user_id: p.user_id, phone: p.phone_e164 });
        }
      }
    }
  }

  await client
    .from("agent_goal_alerts")
    .update({
      dispatched_to: dispatched,
      twilio_sids: sids,
    })
    .eq("id", alertId);

  return true;
}

async function closeOpenAlerts(goalId: string): Promise<number> {
  const client = supabaseAdmin as any;
  const { data, error } = await client
    .from("agent_goal_alerts")
    .update({ closed_at: new Date().toISOString() })
    .eq("goal_id", goalId)
    .is("closed_at", null)
    .select("id");
  if (error) return 0;
  return ((data as unknown[]) ?? []).length;
}

/* ------------------------------------------------------------------ */
/* Constants exposed for tests / other modules                        */
/* ------------------------------------------------------------------ */

export const WATCHDOG_PUBLISHED_HOST = PUBLISHED_HOST;
