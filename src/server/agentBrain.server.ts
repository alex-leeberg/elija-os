/**
 * Phase 9.2 — Heartbeat brain loop (server-only).
 *
 * Single chokepoint that runs every "thought":
 *   1. Throttle on `family_settings.heartbeat_interval_minutes` (event triggers bypass).
 *   2. Load context (data integrity, regulation state, calendar, recent memory).
 *   3. Call Gemini via the Lovable AI Gateway with tool-calling.
 *   4. Execute tool calls server-side (notifications, top-3 queue updates).
 *   5. Append to `agent_thoughts` for full audit/replay.
 *
 * Notes:
 *   - The web "send_web_notification" tool inserts into `agent_notifications`.
 *     UI subscription is wired in Phase 9.3.
 *   - SMS sending is NOT wired in 9.2 — the tool currently only records intent
 *     in `agent_notifications` with channel='sms', status='queued'.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { aiGatewayFetch, AI_CHAT_URL } from "@/server/aiGateway.server";
import { createHash } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { composeSystemPrompt } from "./aiCore.server";
import { isAiPaused } from "./aiBudget.server";
import { handleBiometricAlarm, isBiometricAlarmEvent } from "./biometricAlarms.server";
import { resolveBrainRules } from "./brainRules.server";
import {
  isInQuietHours,
  listCaregivers,
  type CaregiverProfile,
} from "./caregiverProfiles.server";
import {
  buildChildProfileBlock,
  getActiveChildProfile,
} from "./childProfile.server";
import {
  buildTodayPlan,
  summarizeTodayPlanForPrompt,
} from "./dayTemplates.server";
import { ensureCaregiverStubsForPhones } from "./identityGraph.server";
import { computeMeltdownRisk, recallMemory } from "./memory.server";
import {
  fetchUpcomingCalendarEvents,
  summarizeCalendarForPrompt,
} from "./googleCalendar.server";
import { loadDailyHealthContext } from "@/lib/health/dailyHealthContext.server";
import { computeMorningReadiness } from "@/lib/health/morningReadiness";

const AI_GATEWAY_URL = AI_CHAT_URL;
// Agentic Heart Overhaul — heartbeat runs on flash-lite (cheaper, fast enough
// for the recurring tick; complex reasoning was already delegated to tools).
const BRAIN_MODEL = "google/gemini-3.1-flash-lite-preview";

export type ThinkTrigger = "scheduled" | "event" | "manual";

export type ThinkInput = {
  familyId: string;
  trigger: ThinkTrigger;
  eventType?: string | null;
  eventPayload?: Record<string, unknown> | null;
  /** When true, ignore throttle (used by event triggers and manual). */
  bypassThrottle?: boolean;
};

export type ThinkResult = {
  ok: boolean;
  status: "completed" | "throttled" | "error" | "skipped";
  thoughtId?: string | null;
  reason?: string;
  decisions?: number;
  toolCalls?: number;
};

// ---------------------------------------------------------------------------
// Throttle
// ---------------------------------------------------------------------------

async function getHeartbeatSettings(familyId: string): Promise<{
  intervalMinutes: number;
  calendarMode: "home_base" | "external_focus";
  isPaused: boolean;
  heartbeatRanAt: Date | null;
}> {
  const [rules, modeRow] = await Promise.all([
    resolveBrainRules(familyId),
    (supabaseAdmin as any)
      .from("family_settings")
      .select("calendar_mode, heartbeat_ran_at")
      .eq("family_id", familyId)
      .maybeSingle()
      .then((r: any) => r.data),
  ]);
  // Agentic Heart Overhaul: pause is unified via family_settings.ai_paused_until.
  // The legacy is_heartbeat_paused boolean is no longer read here — Master Pause
  // (Brain Board) controls the gate for every LLM cron, including heartbeat.
  const paused = await isAiPaused(familyId);
  return {
    intervalMinutes: rules.heartbeatMinutes,
    calendarMode: (modeRow?.calendar_mode as "home_base" | "external_focus") ?? "home_base",
    isPaused: paused,
    heartbeatRanAt: modeRow?.heartbeat_ran_at ? new Date(modeRow.heartbeat_ran_at) : null,
  };
}

async function getLastThoughtTime(familyId: string): Promise<Date | null> {
  const { data } = await (supabaseAdmin as any)
    .from("agent_thoughts")
    .select("occurred_at")
    .eq("family_id", familyId)
    .order("occurred_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.occurred_at ? new Date(data.occurred_at) : null;
}

// ---------------------------------------------------------------------------
// Context gathering
// ---------------------------------------------------------------------------

type DataIntegrityGap = {
  key: string;
  label: string;
  severity: "low" | "medium" | "high";
};

async function computeDataIntegrity(familyId: string): Promise<{
  today: string;
  gaps: DataIntegrityGap[];
}> {
  const today = new Date().toISOString().slice(0, 10);
  const client = supabaseAdmin as any;
  // Phase 2 (Great Schism Resolution): planner integrity check now sources
  // from `planned_day_items` joined to today's `planned_days` row, matching
  // what the iPad and admin actually see. Reading the legacy `planner_items`
  // table here would silently report "no plan today" once Store A drifts.
  const [{ data: logbook }, { data: nutrition }, { data: plannedDayToday }, { data: tomorrowFuture }] =
    await Promise.all([
      client
        .from("daily_logbook_entries")
        .select("id, mood_rating, sleep_rating")
        .eq("family_id", familyId)
        .eq("entry_date", today)
        .eq("is_deleted", false)
        .maybeSingle(),
      client
        .from("nutrition_logs")
        .select("id")
        .eq("family_id", familyId)
        .eq("log_date", today)
        .eq("is_deleted", false)
        .limit(1),
      client
        .from("planned_days")
        .select("id, planned_day_items!inner(id)")
        .eq("family_id", familyId)
        .eq("plan_date", today)
        .eq("is_deleted", false)
        .eq("planned_day_items.is_deleted", false)
        .limit(1),
      client
        .from("future_timeline_items")
        .select("id")
        .eq("family_id", familyId)
        .eq("is_deleted", false)
        .gte("due_date", today)
        .lte("due_date", new Date(Date.now() + 36 * 3600_000).toISOString().slice(0, 10))
        .limit(1),
    ]);
  const planner = plannedDayToday;

  const gaps: DataIntegrityGap[] = [];
  if (!logbook?.mood_rating) gaps.push({ key: "mood_today", label: "No mood logged today", severity: "medium" });
  if (!logbook?.sleep_rating) gaps.push({ key: "sleep_today", label: "No sleep rating today", severity: "medium" });
  if (!nutrition || nutrition.length === 0)
    gaps.push({ key: "nutrition_today", label: "No nutrition entries today", severity: "low" });
  if (!planner || planner.length === 0)
    gaps.push({ key: "planner_today", label: "No planner items today", severity: "low" });
  if (!tomorrowFuture || tomorrowFuture.length === 0) {
    const hour = new Date().getHours();
    if (hour >= 18)
      gaps.push({ key: "tomorrow_plan", label: "Tomorrow has no scheduled items", severity: "high" });
  }
  return { today, gaps };
}

// ---------------------------------------------------------------------------
// Tool definitions + dispatch
// ---------------------------------------------------------------------------

type ToolCall = { name: string; arguments: Record<string, unknown>; result: unknown };

const BRAIN_TOOLS = [
  {
    type: "function",
    function: {
      name: "send_web_notification",
      description: "Send a web notification (toast/inbox) to a specific caregiver. Use for low/medium urgency.",
      parameters: {
        type: "object",
        properties: {
          caregiver_profile_id: { type: "string" },
          urgency: { type: "string", enum: ["low", "medium", "high", "critical"] },
          title: { type: "string" },
          body: { type: "string" },
          deeplink: { type: "string" },
          dedupe_key: { type: "string" },
        },
        required: ["caregiver_profile_id", "urgency", "title", "body"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "queue_sms",
      description:
        "Queue an SMS to a caregiver (Phase 9.3 wires actual sending). Only for high/critical urgency or when their preferred_channel allows SMS.",
      parameters: {
        type: "object",
        properties: {
          caregiver_profile_id: { type: "string" },
          urgency: { type: "string", enum: ["high", "critical"] },
          body: { type: "string" },
          dedupe_key: { type: "string" },
        },
        required: ["caregiver_profile_id", "urgency", "body"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_top3",
      description: "Replace the rolling Top-3 suggested activities for the child.",
      parameters: {
        type: "object",
        properties: {
          items: {
            type: "array",
            maxItems: 3,
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                rationale: { type: "string" },
                bridge_from_interest: { type: "string" },
                confidence: { type: "number" },
              },
              required: ["title", "rationale"],
            },
          },
        },
        required: ["items"],
      },
    },
  },
] as const;

async function dispatchTool(
  call: { name: string; args: Record<string, unknown> },
  ctx: { familyId: string; thoughtId: string; caregivers: CaregiverProfile[] },
): Promise<unknown> {
  const client = supabaseAdmin as any;

  if (call.name === "send_web_notification" || call.name === "queue_sms") {
    const channel = call.name === "queue_sms" ? "sms" : "web";
    const caregiverId = String(call.args.caregiver_profile_id ?? "");
    const caregiver = ctx.caregivers.find((c) => c.id === caregiverId);
    if (!caregiver) return { ok: false, error: "unknown_caregiver" };

    // Quiet-hours guard for non-critical SMS
    const urgency = String(call.args.urgency ?? "medium");
    if (channel === "sms" && urgency !== "critical" && isInQuietHours(caregiver, new Date())) {
      return { ok: false, suppressed: "quiet_hours" };
    }

    // Dedupe within 6h
    const dedupe = (call.args.dedupe_key as string) || `${call.name}:${caregiverId}`;
    const sixHoursAgo = new Date(Date.now() - 6 * 3600_000).toISOString();
    const { data: dupe } = await client
      .from("agent_notifications")
      .select("id")
      .eq("family_id", ctx.familyId)
      .eq("dedupe_key", dedupe)
      .gte("created_at", sixHoursAgo)
      .neq("status", "suppressed")
      .limit(1);
    if (dupe && dupe.length) return { ok: false, suppressed: "dedupe_6h" };

    const { data, error } = await client
      .from("agent_notifications")
      .insert({
        family_id: ctx.familyId,
        caregiver_profile_id: caregiverId,
        channel,
        urgency,
        title: String(call.args.title ?? "Bear"),
        body: String(call.args.body ?? ""),
        deeplink: (call.args.deeplink as string) || null,
        dedupe_key: dedupe,
        thought_id: ctx.thoughtId,
        status: "queued",
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    return { ok: true, notification_id: data.id };
  }

  if (call.name === "propose_top3") {
    const items = (call.args.items ?? []) as Array<{
      title: string;
      rationale?: string;
      bridge_from_interest?: string;
      confidence?: number;
    }>;
    if (!Array.isArray(items) || !items.length) return { ok: false, error: "empty" };

    // Mark previous active items as expired
    await client
      .from("suggested_activity_queue")
      .update({ status: "expired" })
      .eq("family_id", ctx.familyId)
      .eq("status", "active");

    const rows = items.slice(0, 3).map((it, idx) => ({
      family_id: ctx.familyId,
      position: idx,
      title: String(it.title).slice(0, 200),
      rationale: it.rationale ? String(it.rationale).slice(0, 1000) : null,
      bridge_from_interest: it.bridge_from_interest
        ? String(it.bridge_from_interest).slice(0, 200)
        : null,
      confidence: typeof it.confidence === "number" ? Math.max(0, Math.min(1, it.confidence)) : null,
      thought_id: ctx.thoughtId,
      status: "active",
      valid_until: new Date(Date.now() + 6 * 3600_000).toISOString(),
    }));
    const { error } = await client.from("suggested_activity_queue").insert(rows);
    if (error) return { ok: false, error: error.message };
    return { ok: true, count: rows.length };
  }

  return { ok: false, error: "unknown_tool" };
}

// ---------------------------------------------------------------------------
// Brain entry point
// ---------------------------------------------------------------------------

async function ensureRuntimeConfig(): Promise<void> {
  const cronSecret = process.env.CRON_SECRET;
  const thinkUrl = process.env.AGENT_THINK_URL;
  if (!cronSecret || !thinkUrl) return;
  const client = supabaseAdmin as any;
  const { data: existing } = await client
    .from("agent_runtime_config")
    .select("id, cron_secret, think_url")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!existing) {
    await client.from("agent_runtime_config").insert({ cron_secret: cronSecret, think_url: thinkUrl });
  } else if (existing.cron_secret !== cronSecret || existing.think_url !== thinkUrl) {
    await client
      .from("agent_runtime_config")
      .update({ cron_secret: cronSecret, think_url: thinkUrl, updated_at: new Date().toISOString() })
      .eq("id", existing.id);
  }
}

export async function runHeartbeat(input: ThinkInput): Promise<ThinkResult> {
  const startedAt = Date.now();
  const client = supabaseAdmin as any;
  const isEvent = input.trigger === "event" || input.bypassThrottle === true;
  const settings = await getHeartbeatSettings(input.familyId);
  await ensureRuntimeConfig().catch(() => {});

  // Pass 9.11 — proactive heartbeat pause (Super Admin toggle).
  if (settings.isPaused) {
    await client.from("agent_thoughts").insert({
      family_id: input.familyId,
      trigger: input.trigger,
      status: "skipped",
      summary: "heartbeat-paused",
    });
    return { ok: true, status: "skipped", reason: "paused" };
  }

  // Phase 10 — Biometric alarm short-circuit. Skip the LLM, act mechanically.
  if (isBiometricAlarmEvent(input.eventType)) {
    const result = await handleBiometricAlarm(
      input.familyId,
      input.eventType as string,
      input.eventPayload ?? null,
    );
    const { data: thought } = await client
      .from("agent_thoughts")
      .insert({
        family_id: input.familyId,
        trigger: input.trigger,
        event_type: input.eventType ?? null,
        status: "completed",
        summary: `biometric-alarm:${input.eventType} sms=${result.smsSent}/${result.smsAttempted} injected=${result.injectedItemId ?? "none"}`,
        context_snapshot: { eventPayload: input.eventPayload, result },
        latency_ms: Date.now() - startedAt,
      })
      .select("id")
      .single();
    return {
      ok: true,
      status: "completed",
      thoughtId: thought?.id ?? null,
      decisions: 1 + (result.injectedItemId ? 1 : 0),
      toolCalls: 0,
    };
  }

  // 1. Throttle (cost guardrail)
  if (!isEvent) {
    const interval = settings.intervalMinutes;
    const last = await getLastThoughtTime(input.familyId);
    if (last) {
      const ageMin = (Date.now() - last.getTime()) / 60_000;
      if (ageMin < interval) {
        await client.from("agent_thoughts").insert({
          family_id: input.familyId,
          trigger: input.trigger,
          status: "throttled",
          summary: `Throttled: ${ageMin.toFixed(1)}min < ${interval}min interval`,
        });
        return { ok: true, status: "throttled", reason: "interval" };
      }
    }
  }

  // Identity hygiene: ensure every linked phone has a caregiver stub.
  await ensureCaregiverStubsForPhones(input.familyId).catch(() => 0);

  // 2. Gather context
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const [caregivers, integrity, regulation, calendarEvents, childProfile, todayPlan, dailyHealth] =
    await Promise.all([
      listCaregivers(input.familyId),
      computeDataIntegrity(input.familyId),
      computeMeltdownRisk(input.familyId),
      fetchUpcomingCalendarEvents(input.familyId, { days: 7 }),
      getActiveChildProfile(input.familyId),
      buildTodayPlan(input.familyId, now),
      loadDailyHealthContext(input.familyId, today).catch((err) => {
        console.error("[brain] dailyHealth load failed", err);
        return null;
      }),
    ]);

  const readiness =
    dailyHealth &&
    (dailyHealth.sleep.sleepMinutes != null ||
      dailyHealth.spo2NightAvg != null ||
      dailyHealth.hrvMorningLast != null)
      ? computeMorningReadiness({
          sleepMinutes: dailyHealth.sleep.sleepMinutes,
          sleepScore: dailyHealth.sleep.sleepScoreAvg,
          hrvLast: dailyHealth.hrvMorningLast,
          hrvBaseline: dailyHealth.hrvBaseline14d,
        })
      : null;

  const context = {
    today: integrity.today,
    trigger: input.trigger,
    eventType: input.eventType ?? null,
    eventPayload: input.eventPayload ?? null,
    calendarMode: settings.calendarMode,
    // Delta cursor — anything before this timestamp was already considered on
    // the previous heartbeat; focus reasoning on changes since.
    lastHeartbeatAt: settings.heartbeatRanAt ? settings.heartbeatRanAt.toISOString() : null,
    integrityGaps: integrity.gaps,
    regulation: {
      score: regulation.riskScore,
      band: regulation.band,
      drivers: regulation.drivers,
    },
    dailyHealth: dailyHealth
      ? {
          sleepMinutes: dailyHealth.sleep.sleepMinutes,
          sleepScoreAvg: dailyHealth.sleep.sleepScoreAvg,
          sleepPhaseDominant: dailyHealth.sleep.sleepPhaseDominant,
          spo2NightAvg: dailyHealth.spo2NightAvg,
          spo2NightMin: dailyHealth.spo2NightMin,
          hrvMorningLast: dailyHealth.hrvMorningLast,
          hrvBaseline14d: dailyHealth.hrvBaseline14d,
          counts: dailyHealth.counts,
          readiness,
        }
      : null,
    caregivers: caregivers.map((c) => ({
      id: c.id,
      role: c.role,
      displayName: c.displayName,
      preferredChannel: c.preferredChannel,
      preferredLanguage: c.preferredLanguage,
      escalationPriority: c.escalationPriority,
      hasPhone: !!c.linkedPhoneId,
      quietHoursNow: isInQuietHours(c, new Date()),
    })),
    todayPlan: {
      hasTemplate: !!todayPlan.template,
      templateName: todayPlan.template?.name ?? null,
      itemCount: todayPlan.items.length,
    },
    calendarPreview: calendarEvents.slice(0, 12).map((e) => ({
      title: e.title,
      start: e.start,
      end: e.end,
      allDay: e.allDay,
      location: e.location,
    })),
  };

  // 3. Recall recent memory tied to current state
  let memorySnippet = "";
  try {
    const recall = await recallMemory({
      familyId: input.familyId,
      query:
        input.trigger === "event"
          ? `Critical event: ${input.eventType} with regulation band ${regulation.band}`
          : `Patterns and best activities given mood/sleep gaps and regulation band ${regulation.band}`,
      limit: 4,
    });
    memorySnippet = recall.map((r) => `- ${r.sourceDate ?? "—"}: ${r.content}`).join("\n");
  } catch (err) {
    console.error("[brain] memory recall failed", err);
  }

  // 4. Pre-create the thought row so tools can attach to it
  const { data: thoughtRow, error: thoughtError } = await client
    .from("agent_thoughts")
    .insert({
      family_id: input.familyId,
      trigger: input.trigger,
      event_type: input.eventType ?? null,
      status: "completed",
      context_snapshot: context,
      model: BRAIN_MODEL,
    })
    .select("id")
    .single();
  if (thoughtError || !thoughtRow) {
    console.error("[brain] failed to create thought row", thoughtError);
    return { ok: false, status: "error", reason: "thought_insert_failed" };
  }
  const thoughtId = thoughtRow.id as string;

  // 5. Build prompt + tools
  const calendarModeRules =
    settings.calendarMode === "home_base"
      ? `Calendar mode is HOME_BASE. The family's normal day lives in the day-template, NOT
the Google Calendar. Stay quiet about empty calendar slots — they are expected.
Only nudge when the template is missing items, the regulation band is elevated/high,
or a real data integrity gap exists.`
      : `Calendar mode is EXTERNAL_FOCUS. Empty calendar slots are unusual and may indicate
a missed appointment or unfilled day. It's OK to suggest filling them via Top-3.`;

  const eventBlock = isEvent
    ? `\n# 🚨 EVENT_TRIGGER — YOU WERE WOKEN UP FOR A REASON\nThis is NOT a routine heartbeat. A live anomaly fired the database trigger:\n  - eventType: ${input.eventType ?? "(unspecified)"}\n  - payload: ${JSON.stringify(input.eventPayload ?? {}, null, 2)}\nPrioritise responding to THIS event before anything else. Choose the right caregiver\n(escalation_priority + preferredChannel) and use queue_sms if urgency is high/critical.\n`
    : "";

  const taskPrompt = `# TASK — Heartbeat thought
You are running an automated heartbeat tick for the family.
${eventBlock}
Decide which (if any) tools to call:
- Use \`send_web_notification\` for low/medium urgency nudges to caregivers.
- Use \`queue_sms\` ONLY for high/critical urgency, AND only when the caregiver's
  preferredChannel is "sms" or "either", AND their quietHoursNow is false (unless critical).
- Use \`propose_top3\` whenever you can suggest 1-3 next-best activities for the child.
- For dedupe, set \`dedupe_key\` to a stable string per gap (e.g. "mood_today_${integrity.today}").
- Mirror the caregiver's preferredLanguage in notification body.
- Always respect the CHILD_PROFILE rules of engagement, triggers, and calming strategies.
- If everything looks good, you may call NO tools.

# CALENDAR MODE
${calendarModeRules}

# CONTEXT
${JSON.stringify(context, null, 2)}

# TODAY PLAN (template + calendar fusion)
${summarizeTodayPlanForPrompt(todayPlan)}

# RECENT MEMORY (top hits)
${memorySnippet || "(none)"}

# CALENDAR (next 7 days, primary)
${summarizeCalendarForPrompt(calendarEvents)}
`;

  const { prompt: systemPrompt } = await composeSystemPrompt(input.familyId, taskPrompt, {
    childProfileBlock: buildChildProfileBlock(childProfile),
  });
  const promptHash = createHash("sha256").update(systemPrompt).digest("hex").slice(0, 16);

  // 6. Call the LLM
  const apiKey = process.env.LOVABLE_API_KEY;
  let toolCalls: ToolCall[] = [];
  let summaryText = "";
  let llmError: string | null = null;

  if (!apiKey) {
    llmError = "LOVABLE_API_KEY missing";
  } else {
    try {
      const res = await aiGatewayFetch(AI_GATEWAY_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: BRAIN_MODEL,
          messages: [{ role: "system", content: systemPrompt }],
          tools: BRAIN_TOOLS,
          tool_choice: "auto",
        }),
      }, { familyId: input.familyId, trigger: "cron" });
      if (!res.ok) {
        llmError = `gateway ${res.status}`;
        console.error("[brain] gateway error", res.status, (await res.text()).slice(0, 400));
      } else {
        const json = (await res.json()) as any;
        const choice = json.choices?.[0]?.message;
        summaryText = (choice?.content as string) || "";
        const calls = (choice?.tool_calls ?? []) as Array<{
          function?: { name?: string; arguments?: string };
        }>;
        for (const tc of calls) {
          const name = tc.function?.name;
          if (!name) continue;
          let args: Record<string, unknown> = {};
          try {
            args = JSON.parse(tc.function?.arguments || "{}");
          } catch {
            args = {};
          }
          const result = await dispatchTool({ name, args }, { familyId: input.familyId, thoughtId, caregivers });
          toolCalls.push({ name, arguments: args, result });
        }
      }
    } catch (err) {
      llmError = err instanceof Error ? err.message : String(err);
      console.error("[brain] llm call failed", err);
    }
  }

  // 7. Update thought row with outcome
  await client
    .from("agent_thoughts")
    .update({
      summary: summaryText.slice(0, 2000) || (llmError ? `error: ${llmError}` : "no-op"),
      tool_calls: toolCalls,
      prompt_hash: promptHash,
      latency_ms: Date.now() - startedAt,
      status: llmError ? "error" : "completed",
      error: llmError,
    })
    .eq("id", thoughtId);

  // 8. Advance the heartbeat delta cursor so the next tick can ship only the
  // events that occurred since this moment (Agentic Heart Overhaul J).
  await client
    .from("family_settings")
    .update({ heartbeat_ran_at: new Date().toISOString() })
    .eq("family_id", input.familyId);

  return {
    ok: !llmError,
    status: llmError ? "error" : "completed",
    thoughtId,
    decisions: toolCalls.length,
    toolCalls: toolCalls.length,
    reason: llmError ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// Multi-family fan-out (used by the global cron)
// ---------------------------------------------------------------------------

export async function runHeartbeatForAllFamilies(trigger: ThinkTrigger = "scheduled"): Promise<{
  families: number;
  results: Array<{ familyId: string; status: ThinkResult["status"] }>;
}> {
  const { data } = await (supabaseAdmin as any)
    .from("families")
    .select("id")
    .eq("is_deleted", false);
  const families = (data ?? []) as Array<{ id: string }>;
  const results: Array<{ familyId: string; status: ThinkResult["status"] }> = [];
  for (const f of families) {
    try {
      const r = await runHeartbeat({ familyId: f.id, trigger });
      results.push({ familyId: f.id, status: r.status });
    } catch (err) {
      console.error("[brain] family heartbeat failed", f.id, err);
      results.push({ familyId: f.id, status: "error" });
    }
  }
  return { families: families.length, results };
}
