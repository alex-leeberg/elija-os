/**
 * Phase 6 — Agentic RCA & Self-Healing cron.
 *
 * Runs every 2 minutes. For every open `agent_goal_alerts` row that has aged
 * past a severity-based grace window, asks Lovable AI Gateway (Gemini 2.5 Pro)
 * to diagnose root cause from (alert + last 50 goal runs + last 20 family
 * events) and emit ONE action via tool-calling:
 *   - retry_now      : invoke the goal's owner_route immediately.
 *   - disable_goal   : flip agent_goals.enabled=false for this family+slug.
 *   - escalate_to_po : insert a family_event so the PO surfaces the alert.
 *   - no_action      : record reasoning only.
 *
 * Every attempt — including the AI's hypothesis and raw response — is
 * persisted to `agent_rca_attempts`. The handler itself is wrapped with
 * withGoalRun("agent_rca") so the watchdog instruments it.
 *
 * Idempotency: skip alerts that already have an attempt within the last 5min.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { isAiPaused, withAiBudget } from "@/server/aiBudget.server";

const AI_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash";

// Severity → minimum age (seconds) before RCA engages. Critical jumps fast,
// medium gives the watchdog time to self-resolve, low waits longer to avoid
// noise.
const GRACE_BY_SEVERITY: Record<string, number> = {
  critical: 60,
  high: 180,
  medium: 300,
  low: 600,
};

// Don't re-RCA the same alert more often than this.
const REATTEMPT_COOLDOWN_S = 300;

type Action = "retry_now" | "disable_goal" | "escalate_to_po" | "no_action";

// Zero-LLM pre-pass: deterministic verdicts cover the obvious cases (transient
// 5xx/timeouts → retry; chronic failures past max_retries → escalate/disable).
// The LLM is only engaged when the signal is ambiguous.
const PROTECTED_GOALS = new Set([
  "watchdog",
  "watchdog_canary_sql",
  "health_monitoring",
  "real_world_escalation",
  "escalation_dispatch",
  "trusted_human_failover",
  "sleep_circadian_guardian",
]);

function deterministicVerdict(alert: AlertRow, goal: GoalRow): {
  action: Action;
  hypothesis: string;
} | null {
  const err = (alert.error ?? "").toLowerCase();
  const transient =
    /timeout|timed out|etimedout|econnreset|fetch failed|network|socket hang up|503|502|504|429/.test(err);
  if (transient && goal.consecutive_failures < goal.max_retries) {
    return {
      action: "retry_now",
      hypothesis: `Deterministic verdict: transient error pattern (${err.slice(0, 80)}). Retrying.`,
    };
  }
  if (goal.consecutive_failures >= Math.max(1, goal.max_retries)) {
    if (PROTECTED_GOALS.has(goal.slug)) {
      return {
        action: "escalate_to_po",
        hypothesis: `Deterministic verdict: protected goal '${goal.slug}' failed ${goal.consecutive_failures}× — escalating to PO.`,
      };
    }
    return {
      action: "escalate_to_po",
      hypothesis: `Deterministic verdict: ${goal.consecutive_failures} consecutive failures (max=${goal.max_retries}). Escalating.`,
    };
  }
  return null;
}

type AlertRow = {
  id: string;
  goal_id: string;
  family_id: string;
  opened_at: string;
  severity: string | null;
  kind: string | null;
  error: string | null;
};

type GoalRow = {
  id: string;
  slug: string;
  title: string;
  enabled: boolean;
  owner_route: string | null;
  consecutive_failures: number;
  max_retries: number;
};

async function diagnoseAlert(alert: AlertRow, goal: GoalRow): Promise<{
  ok: boolean;
  reason?: string;
  hypothesis?: string;
  action?: Action;
  raw?: any;
}> {
  const client = supabaseAdmin as any;

  const [{ data: runs }, { data: events }] = await Promise.all([
    client
      .from("agent_goal_runs")
      .select("started_at, status, duration_ms, http_status, error")
      .eq("goal_id", goal.id)
      .order("started_at", { ascending: false })
      .limit(50),
    client
      .from("family_events")
      .select("occurred_at, event_type, severity, source")
      .eq("family_id", alert.family_id)
      .order("occurred_at", { ascending: false })
      .limit(20),
  ]);

  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) return { ok: false, reason: "missing-LOVABLE_API_KEY" };

  const inputs = {
    alert: {
      kind: alert.kind,
      severity: alert.severity,
      opened_at: alert.opened_at,
      error: (alert.error ?? "").slice(0, 1500),
    },
    goal: {
      slug: goal.slug,
      title: goal.title,
      owner_route: goal.owner_route,
      consecutive_failures: goal.consecutive_failures,
      max_retries: goal.max_retries,
      enabled: goal.enabled,
    },
    last_runs: runs ?? [],
    family_events: events ?? [],
  };

  const systemPrompt =
    "You are Medo's SRE brain for one autistic child's family operations system. " +
    "An agent goal raised an alert. You diagnose root cause from the data and pick ONE action. " +
    "Bias to safety: prefer `no_action` or `escalate_to_po` over destructive choices. " +
    "Use `retry_now` ONLY for transient failures (timeouts, 5xx, network). " +
    "Use `disable_goal` ONLY if the same error repeats >5 times AND looks like a code/config bug, never for biometric or safety-critical goals. " +
    "Reply ONLY via the structured tool call.";

  const res = await fetch(AI_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: JSON.stringify(inputs).slice(0, 12000) },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "submit_rca",
            description: "Submit RCA hypothesis and chosen action",
            parameters: {
              type: "object",
              properties: {
                hypothesis: { type: "string", description: "1-3 sentence root cause" },
                action: {
                  type: "string",
                  enum: ["retry_now", "disable_goal", "escalate_to_po", "no_action"],
                },
              },
              required: ["hypothesis", "action"],
              additionalProperties: false,
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "submit_rca" } },
    }),
  });

  if (!res.ok) return { ok: false, reason: `ai-${res.status}` };
  const json = (await res.json()) as any;
  const args = json?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!args) return { ok: false, reason: "no-tool-call", raw: json };
  let parsed: { hypothesis: string; action: Action };
  try {
    parsed = JSON.parse(args);
  } catch {
    return { ok: false, reason: "bad-json", raw: json };
  }
  return {
    ok: true,
    hypothesis: parsed.hypothesis,
    action: parsed.action,
    raw: json,
  };
}

async function executeAction(
  action: Action,
  alert: AlertRow,
  goal: GoalRow,
  hypothesis: string,
): Promise<string> {
  const client = supabaseAdmin as any;

  if (action === "no_action") return "Recorded reasoning, no remediation needed.";

  if (action === "disable_goal") {
    // Safety: never auto-disable critical safety goals.
    const PROTECTED = new Set([
      "watchdog",
      "watchdog_canary_sql",
      "health_monitoring",
      "real_world_escalation",
      "escalation_dispatch",
      "trusted_human_failover",
      "sleep_circadian_guardian",
    ]);
    if (PROTECTED.has(goal.slug)) {
      return `Refused to disable protected goal '${goal.slug}'; escalating instead.`;
    }
    await client
      .from("agent_goals")
      .update({ enabled: false })
      .eq("id", goal.id);
    return `Disabled goal '${goal.slug}'.`;
  }

  if (action === "retry_now") {
    if (!goal.owner_route) return "No owner_route to retry.";
    const baseUrl =
      process.env.PUBLIC_BASE_URL ??
      process.env.LOVABLE_PROJECT_BASE_URL ??
      "https://project--2eccc0ad-6d31-4784-a015-a97826278b34.lovable.app";
    const url = `${baseUrl}${goal.owner_route}`;
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
        },
        body: "{}",
      });
      return `Retried ${goal.owner_route} → HTTP ${r.status}.`;
    } catch (e) {
      return `Retry failed: ${(e as Error).message.slice(0, 200)}`;
    }
  }

  if (action === "escalate_to_po") {
    await client.from("family_events").insert({
      family_id: alert.family_id,
      event_type: "agent_rca_escalation",
      source: "agent_rca",
      severity: "high",
      payload: {
        alert_id: alert.id,
        goal_slug: goal.slug,
        hypothesis,
      },
      related_id: alert.id,
    });
    return "Escalated to PO via family_events.";
  }

  return "Unknown action.";
}

async function runRcaScan(): Promise<{
  evaluated: number;
  diagnosed: number;
  acted: number;
  skipped: number;
}> {
  const client = supabaseAdmin as any;

  const { data: openAlerts } = await client
    .from("agent_goal_alerts")
    .select("id, goal_id, family_id, opened_at, severity, kind, error")
    .is("closed_at", null)
    .order("opened_at", { ascending: true })
    .limit(50);

  const alerts = (openAlerts ?? []) as AlertRow[];
  let evaluated = 0;
  let diagnosed = 0;
  let acted = 0;
  let skipped = 0;
  const now = Date.now();

  for (const alert of alerts) {
    evaluated++;
    const ageS = (now - new Date(alert.opened_at).getTime()) / 1000;
    const grace = GRACE_BY_SEVERITY[alert.severity ?? "medium"] ?? 300;
    if (ageS < grace) {
      skipped++;
      continue;
    }

    // Cooldown: any recent attempt for this alert?
    const sinceISO = new Date(now - REATTEMPT_COOLDOWN_S * 1000).toISOString();
    const { data: recent } = await client
      .from("agent_rca_attempts")
      .select("id")
      .eq("alert_id", alert.id)
      .gte("attempted_at", sinceISO)
      .limit(1);
    if (recent && recent.length > 0) {
      skipped++;
      continue;
    }

    const { data: g } = await client
      .from("agent_goals")
      .select("id, slug, title, enabled, owner_route, consecutive_failures, max_retries")
      .eq("id", alert.goal_id)
      .maybeSingle();
    if (!g) {
      skipped++;
      continue;
    }
    const goal = g as GoalRow;

    // Zero-LLM pre-pass — most alerts are obvious transient/chronic patterns.
    const verdict = deterministicVerdict(alert, goal);
    if (verdict) {
      diagnosed++;
      const outcome = await executeAction(verdict.action, alert, goal, verdict.hypothesis);
      if (verdict.action !== "no_action") acted++;
      await client.from("agent_rca_attempts").insert({
        family_id: alert.family_id,
        goal_id: goal.id,
        alert_id: alert.id,
        hypothesis: verdict.hypothesis.slice(0, 2000),
        attempted_action: verdict.action,
        outcome: outcome.slice(0, 1000),
        model: "deterministic",
        raw_response: null,
      });
      continue;
    }

    // Cost guard: skip if family AI is paused or agent_rca budget is exhausted.
    if (await isAiPaused(alert.family_id)) { skipped++; continue; }
    const budgeted = await withAiBudget(alert.family_id, "agent_rca", 3, async () =>
      diagnoseAlert(alert, goal),
    );
    if (!budgeted.ok) { skipped++; continue; }
    const dx = budgeted.result;
    if (!dx.ok || !dx.action) {
      await client.from("agent_rca_attempts").insert({
        family_id: alert.family_id,
        goal_id: goal.id,
        alert_id: alert.id,
        hypothesis: `Diagnosis failed: ${dx.reason ?? "unknown"}`,
        attempted_action: "no_action",
        outcome: "AI diagnosis failed; no action taken.",
        model: MODEL,
        raw_response: dx.raw ?? null,
      });
      skipped++;
      continue;
    }
    diagnosed++;

    const outcome = await executeAction(dx.action, alert, goal, dx.hypothesis ?? "");
    if (dx.action !== "no_action") acted++;

    await client.from("agent_rca_attempts").insert({
      family_id: alert.family_id,
      goal_id: goal.id,
      alert_id: alert.id,
      hypothesis: (dx.hypothesis ?? "").slice(0, 2000),
      attempted_action: dx.action,
      outcome: outcome.slice(0, 1000),
      model: MODEL,
      raw_response: dx.raw ?? null,
    });
  }

  return { evaluated, diagnosed, acted, skipped };
}

export const Route = createFileRoute("/api/public/cron/agent-rca")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("agent_rca", () => runRcaScan());
        if (!wrapped.ok) {
          return Response.json(
            { ok: false, error: wrapped.error?.slice(0, 500) },
            { status: 500 },
          );
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
