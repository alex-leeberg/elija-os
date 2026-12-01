/**
 * Phase 7 — Bear Agent (server-only).
 *
 * Single shared LLM/tool loop that powers BOTH the SMS webhook and the
 * unified web chat. Identical persona (AI Core), identical tools — only the
 * channel-specific format differs (SMS = ≤320 char plaintext, Web = up to
 * ~1200 chars markdown).
 *
 * Returns a structured result: the reply text, the tool calls executed
 * (with summaries), and the active core id used for provenance.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
import { aiGatewayFetch, AI_CHAT_URL } from "@/server/aiGateway.server";
import { writeDayLogbookEntry } from "./logbookRow.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { composeSystemPrompt } from "./aiCore.server";
import {
  buildCaregiverPromptBlock,
  getCaregiverByPhoneE164,
  getCaregiverByUserId,
} from "./caregiverProfiles.server";
import { recordFamilyEvent } from "./familyEvents.server";
import {
  listHealthMetricKeysForAgent,
  logHealthObservationForAgent,
  queryHealthObservationsForAgent,
} from "./healthObservations.server";
import { fetchRelevantMemoryFor } from "./memory.server";
import {
  buildMedicalContext,
  formatMedicalContextForPrompt,
  maybeFileMedicalTrendProposal,
  normalizeMedicalContextArgs,
} from "./bearAgent.medicalContext.server";


const AI_GATEWAY_URL = AI_CHAT_URL;
const AGENT_MODEL = "google/gemini-3-flash-preview";

export type BearChannel = "sms" | "web";

export type BearAgentMessage = {
  role: "parent" | "ai" | "system";
  body: string;
  occurredAt: string;
  source?: string;
  authorName?: string | null;
};

import { replyLanguageInstruction } from "@elija-os/core/i18n/contentLocale";

export type BearAgentInput = {
  familyId: string;
  channel: BearChannel;
  /** Most recent message first OR last? We require oldest first for the LLM. */
  history: BearAgentMessage[];
  latestUserMessage: string;
  /** For attribution (e.g. parent that sent the SMS / authored the web msg). */
  userId: string | null;
  /** Optional context label for the prompt (e.g. "Maria via SMS"). */
  authorLabel?: string | null;
  /** When channel === 'sms', the originating phone (for tool attribution). */
  fromE164?: string | null;
};

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type BearToolTrace = {
  name: string;
  ok: boolean;
  summary: string;
  args: { [key: string]: JsonValue };
  result: { [key: string]: JsonValue };
};

export type BearAgentResult = {
  reply: string;
  toolCalls: BearToolTrace[];
  coreId: string | null;
  proposalId: string | null;
};

// =============================================================================
// Channel-aware task prompt
// =============================================================================

const SMS_TASK_PROMPT = `# CHANNEL: SMS (Twilio)
Reply in ONE SMS. Hard limit: 320 characters. Aim for under 160.
- Plain text only — no markdown, no bullet points, no emoji unless the parent used one first.
- Mirror the parent's language (DE/EN). If unclear, use English.
- Always sound like the bear: warm, short, present, never clinical.`;

const WEB_TASK_PROMPT = `# CHANNEL: WEB (in-app chat)
Reply inside the ElijaOS app's Bear chat.
- Markdown is allowed (bold, lists, line breaks). Keep it readable.
- Soft cap ~1200 characters. Be substantive when helpful, terse when not.
- Mirror the parent's language (DE/EN).
- Never break character. You are the bear, watching over the child.`;

const SHARED_TASK_BODY = `
You are receiving a message from one of the child's parents/caregivers in the
ElijaOS Command Center. They might be:
- logging the day's mood / sleep
- logging a notable moment ("meltdown at the supermarket")
- asking you to mutate the schedule ("erst um 17:00 nach Landsberg")
- asking you to create a new activity concept
- asking a quick question about today / recent days
- venting or thinking aloud

# AVAILABLE TOOLS — USE THEM WHEN APPROPRIATE
You can act, not only chat. Call AT MOST ONE tool per turn.

- log_daily_entry — sleep/mood/notes for today (ratings 1–5; omit if unclear).
- record_family_event — a single notable moment (NOT a daily rating).
- create_activity_concept — when the parent asks to add a new activity to the library.
- add_planner_item — append a SINGLE activity to TODAY's queue. The concept is auto-created if it doesn't exist yet (with the Elija Bear brand mark).
- fill_planner_gaps — REGENERATE today's plan around existing manual/locked items. ALWAYS prefer this over add_planner_item when the parent asks to "fill the day", "plan around X", "add a few quiet activities", or otherwise wants MULTIPLE items inserted at once. Pass the parent's intent verbatim as manualContext (e.g. "Muttertag, ruhig, viel Wald").
- reschedule_planner_item — change start_time or day_segment of an existing item.
- query_recent_logbook — read last 7 days of sleep/mood/notes.
- query_today_plan — read today's queue.
- recall_memory — semantic search over the child's long-term history (day summaries, logbook,
  documents, notable events). USE THIS when the parent asks about past patterns, trends,
  or "do you remember when…?" Pass a focused query string and an optional ISO date range.
  Quote the most relevant snippets with their dates in your reply so the parent sees the
  evidence.
- create_future_item — add a parental to-do, appointment, reminder or milestone that
  belongs ABOVE today on the timeline (e.g. "Termin Logopädie nächsten Mittwoch 10:00").
- update_future_item — change a pending to-do/appointment (title, dueDate, dueTime, priority).
- complete_future_item — mark a to-do/appointment as done when the parent confirms it.

- list_health_metric_keys — list the trackable health metrics (weight, height, head_circumference, etc.).
- list_health_metric_keys — list the trackable health metrics (weight, height, head_circumference, etc.).
- query_health_observations — read recent rows of a specific health metric. For ANY question
  about a tracked health metric (weight, height, head circumference, glucose, sleep score…)
  you MUST call this BEFORE answering. Never claim "no data" based on semantic memory alone.
- log_health_observation — record a new health measurement when the parent reports one
  ("the child weighs 19.8 kg today").
- medical_context — READ-ONLY clinical brief for a tracked metric: recent observations
  with origin_label + date, KiGGS percentile band (needs biological_sex on the profile),
  document summaries, and any significant downward trend. Call this BEFORE any answer
  that touches growth, percentiles, or trends. Cite origin_label + date for every value
  you mention, NEVER invent numbers, and always frame the reply as informational — not
  medical advice. A ≥2-band drop automatically files a brain_rule_proposal; suggest, don't prescribe.

After a tool call you'll get the result. Then produce a short bear
confirmation in the channel's format. If the message is just chitchat or a
question you can answer from the conversation context, do NOT call a tool.
NEVER claim you added/filled/rescheduled something without an OK tool result —
if the tool failed, say so honestly.

`;

function buildTaskPrompt(channel: BearChannel): string {
  return (channel === "sms" ? SMS_TASK_PROMPT : WEB_TASK_PROMPT) + "\n\n" + SHARED_TASK_BODY;
}

// =============================================================================
// Tool schema
// =============================================================================

const TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "log_daily_entry",
      description:
        "Upsert today's daily logbook entry (sleep + mood + notes). Use when the parent reports the day's overall state.",
      parameters: {
        type: "object",
        properties: {
          sleepRating: { type: "integer", description: "1 (worst) to 5 (best). Use 0 if unknown." },
          moodRating: { type: "integer", description: "1 (worst) to 5 (best). Use 0 if unknown." },
          notes: { type: "string", description: "Free-text notes for the day. Empty string if none." },
        },
        required: ["sleepRating", "moodRating", "notes"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "record_family_event",
      description:
        "Append a single notable moment to the family timeline (NOT a daily rating). Meltdowns, wins, observations.",
      parameters: {
        type: "object",
        properties: {
          summary: { type: "string", description: "One-sentence summary. Max 200 chars." },
        },
        required: ["summary"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "create_activity_concept",
      description:
        "Create a new activity_concept for the family. Use when the parent describes a brand-new activity to add to the library.",
      parameters: {
        type: "object",
        properties: {
          label: { type: "string", description: "Short human label, e.g. 'Matschpfütze springen'. Max 80 chars." },
          activityPrompt: {
            type: "string",
            description: "Optional one-sentence prompt shown to the child. Empty string if none.",
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "Lowercase tags like 'outdoor','sensory'. Empty array if unsure.",
          },
        },
        required: ["label", "activityPrompt", "tags"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "add_planner_item",
      description:
        "Append an existing activity_concept to TODAY's planner queue at a given day_segment / optional start_time.",
      parameters: {
        type: "object",
        properties: {
          conceptLabel: {
            type: "string",
            description: "Label of the existing concept to add (case-insensitive match).",
          },
          daySegment: {
            type: "string",
            enum: ["morning", "late_morning", "noon", "afternoon", "evening"],
          },
          startTime: { type: "string", description: "HH:mm or empty string." },
        },
        required: ["conceptLabel", "daySegment", "startTime"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "fill_planner_gaps",
      description:
        "Regenerate TODAY's planner around any existing manual/locked items. Use when the parent asks to fill the day, plan around something, or add multiple activities at once. The bear AI planner will produce a coherent day given the parent's intent.",
      parameters: {
        type: "object",
        properties: {
          manualContext: {
            type: "string",
            description:
              "Free-text intent from the parent, used as the planning brief (e.g. 'Muttertag, ruhig, viel Wald'). Empty string if no special instructions.",
          },
          transitionGranularity: {
            type: "string",
            enum: ["low", "medium", "high"],
            description: "How many transition/regulation steps to insert. Default 'medium'.",
          },
        },
        required: ["manualContext", "transitionGranularity"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "reschedule_planner_item",
      description: "Change start_time and/or day_segment of an existing TODAY's planner item.",
      parameters: {
        type: "object",
        properties: {
          conceptLabel: { type: "string", description: "Label of the planner item to move." },
          newStartTime: { type: "string", description: "HH:mm or empty string to clear." },
          newDaySegment: {
            type: "string",
            enum: ["morning", "late_morning", "noon", "afternoon", "evening", "unchanged"],
            description: "New day segment, or 'unchanged' to leave as-is.",
          },
        },
        required: ["conceptLabel", "newStartTime", "newDaySegment"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "query_recent_logbook",
      description: "Return the last 7 days of daily_logbook_entries (sleep, mood, notes).",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "query_today_plan",
      description: "Return today's planner queue (concept labels, day_segment, start_time).",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "recall_memory",
      description:
        "Semantic search over the child's long-term history (day summaries, logbook, documents, notable events). Use for past patterns, trends, or specific memories.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Focused natural-language query, e.g. 'meltdowns after dentist visits'.",
          },
          fromDate: {
            type: "string",
            description: "Optional ISO start date YYYY-MM-DD, or empty string.",
          },
          toDate: {
            type: "string",
            description: "Optional ISO end date YYYY-MM-DD, or empty string.",
          },
          limit: {
            type: "integer",
            description: "Max results to return (1-12). Use 6 if unsure.",
          },
        },
        required: ["query", "fromDate", "toDate", "limit"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "create_future_item",
      description:
        "Create a pending to-do, appointment, reminder, or milestone for the future timeline (above Today).",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short title (max 280 chars)." },
          notes: { type: "string", description: "Optional details. Use empty string if none." },
          kind: {
            type: "string",
            enum: ["todo", "appointment", "reminder", "milestone"],
            description: "Item kind. Default 'todo'.",
          },
          priority: {
            type: "string",
            enum: ["low", "normal", "high", "urgent"],
            description: "Priority. Default 'normal'.",
          },
          dueDate: {
            type: "string",
            description: "ISO YYYY-MM-DD due date, or empty string if no date.",
          },
          dueTime: {
            type: "string",
            description: "HH:MM 24h time, or empty string if no time.",
          },
        },
        required: ["title", "notes", "kind", "priority", "dueDate", "dueTime"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "update_future_item",
      description:
        "Update an existing pending future item by id (e.g. reschedule, rename, change priority).",
      parameters: {
        type: "object",
        properties: {
          itemId: { type: "string", description: "UUID of the future item." },
          title: { type: "string", description: "New title, or empty string to keep." },
          notes: { type: "string", description: "New notes, or empty string to keep." },
          priority: {
            type: "string",
            enum: ["low", "normal", "high", "urgent", "keep"],
            description: "New priority, or 'keep' to leave unchanged.",
          },
          dueDate: {
            type: "string",
            description: "New ISO date, '' to keep, or 'null' to clear.",
          },
          dueTime: {
            type: "string",
            description: "New HH:MM time, '' to keep, or 'null' to clear.",
          },
          status: {
            type: "string",
            enum: ["pending", "in_progress", "cancelled", "keep"],
            description: "Set status (use complete_future_item to mark done), or 'keep' to leave unchanged.",
          },
        },
        required: ["itemId", "title", "notes", "priority", "dueDate", "dueTime", "status"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "complete_future_item",
      description: "Mark a future to-do/appointment as completed.",
      parameters: {
        type: "object",
        properties: {
          itemId: { type: "string", description: "UUID of the future item." },
        },
        required: ["itemId"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "schedule_reminder",
      description:
        "Schedule a natural-language reminder. Use when the parent says 'remind me/us/my wife/my husband to X at <when>'. Default channel = 'both'.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "What to remind about (max 280 chars)." },
          whenIso: {
            type: "string",
            description:
              "Absolute reminder time as ISO datetime in Europe/Berlin local time, e.g. '2026-05-09T07:20:00'. Resolve relative phrases ('tomorrow 7:20', 'in 3 days') against the current local time provided in the system prompt.",
          },
          recipient: {
            type: "string",
            enum: ["me", "partner", "all"],
            description: "Who to alert. 'me' = the sender, 'partner' = the OTHER admin parent, 'all' = every admin parent.",
          },
          channel: {
            type: "string",
            enum: ["sms", "web", "both"],
            description: "How to deliver. Default 'both'.",
          },
          repeatUntilDone: {
            type: "boolean",
            description: "If true, keep firing every ~60 min until completed/cancelled. Default false.",
          },
          notes: { type: "string", description: "Optional details. Empty string if none." },
        },
        required: ["title", "whenIso", "recipient", "channel", "repeatUntilDone", "notes"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "snooze_reminder",
      description:
        "Reschedule a previously fired reminder. Use when the parent replies 'not now', 'in 2 hours', 'tomorrow morning', etc. If reminderId is unknown, omit it and the server will pick the most recent reminder fired to this sender.",
      parameters: {
        type: "object",
        properties: {
          reminderId: {
            type: "string",
            description: "UUID of the reminder. Empty string to auto-pick the latest one fired to the sender.",
          },
          whenIso: {
            type: "string",
            description:
              "New absolute time (ISO local Europe/Berlin), or empty string to use relativeMinutes.",
          },
          relativeMinutes: {
            type: "integer",
            description: "Minutes from now. 0 if not used.",
          },
        },
        required: ["reminderId", "whenIso", "relativeMinutes"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "cancel_reminder",
      description:
        "Cancel a reminder ('done', 'no longer needed', 'I did it already'). If reminderId is unknown, omit and server picks latest fired to sender.",
      parameters: {
        type: "object",
        properties: {
          reminderId: {
            type: "string",
            description: "UUID of the reminder. Empty string to auto-pick latest fired to sender.",
          },
        },
        required: ["reminderId"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "list_active_reminders",
      description: "List the family's pending reminders (max 20). Useful for 'what reminders do I have?'",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "list_health_metric_keys",
      description:
        "List the trackable health metric keys (e.g. weight, height, head_circumference, glucose, sleep_score) so you know what query_health_observations accepts.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "query_health_observations",
      description:
        "Read the most recent rows of a specific health metric for the child, newest first. MUST be called before answering any question about a tracked health metric (weight, height, head circumference, glucose, sleep_score, etc.).",
      parameters: {
        type: "object",
        properties: {
          metricKey: { type: "string", description: "e.g. 'weight', 'height', 'head_circumference'." },
          fromDate: { type: "string", description: "Optional ISO YYYY-MM-DD start, or empty string." },
          toDate: { type: "string", description: "Optional ISO YYYY-MM-DD end, or empty string." },
          limit: { type: "integer", description: "Max rows (1-30). Use 10 if unsure." },
        },
        required: ["metricKey", "fromDate", "toDate", "limit"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "log_health_observation",
      description:
        "Record a new numeric health measurement when the parent reports one (e.g. 'the child weighs 19.8 kg today'). Uses today's timestamp unless observedAt is provided.",
      parameters: {
        type: "object",
        properties: {
          metricKey: { type: "string", description: "e.g. 'weight', 'height', 'head_circumference'." },
          valueNumeric: { type: "number", description: "Numeric value in the metric's natural unit (e.g. kg for weight)." },
          unit: { type: "string", description: "Unit override, or empty string to use the metric default." },
          observedAt: { type: "string", description: "Optional ISO timestamp, or empty string for now." },
          notes: { type: "string", description: "Optional notes. Empty string if none." },
        },
        required: ["metricKey", "valueNumeric", "unit", "observedAt", "notes"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "medical_context",
      description:
        "READ-ONLY medical brief for a tracked metric (weight, height, head_circumference, etc.). Returns recent observations with origin_label + date, KiGGS percentile band (when biological_sex is set on the child profile), document summaries, and any significant downward percentile trend. Use BEFORE giving any medically-relevant answer. You MUST cite origin_label and date for every value in your reply, NEVER invent numbers, and always frame the response as informational — not medical advice.",
      parameters: {
        type: "object",
        properties: {
          metricKey: { type: "string", description: "e.g. 'weight', 'height', 'head_circumference'." },
          lookbackDays: { type: "integer", description: "How many days of history to consider. Default 365." },
        },
        required: ["metricKey", "lookbackDays"],
      },
    },
  },
];


// =============================================================================
// Tool execution
// =============================================================================

type ToolCtx = {
  familyId: string;
  userId: string | null;
  channel: BearChannel;
  fromE164: string | null;
  /** Latest user message (raw). Used for keyword-based channel inference. */
  userPrompt?: string | null;
};


function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeTime(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!m) return null;
  const h = Math.max(0, Math.min(23, parseInt(m[1], 10)));
  const mm = Math.max(0, Math.min(59, parseInt(m[2], 10)));
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

async function execLogDailyEntry(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const client = supabaseAdmin as any;
  const sleepRaw = Number(args?.sleepRating ?? 0);
  const moodRaw = Number(args?.moodRating ?? 0);
  const sleepRating = sleepRaw >= 1 && sleepRaw <= 5 ? Math.round(sleepRaw) : null;
  const moodRating = moodRaw >= 1 && moodRaw <= 5 ? Math.round(moodRaw) : null;
  const notes = typeof args?.notes === "string" ? args.notes.trim() : "";
  const entryDate = todayIsoDate();

  const { id: entryId, isNew, error: writeErr } = await writeDayLogbookEntry(
    client,
    { familyId: ctx.familyId, userId: ctx.userId, dayKey: entryDate },
    { sleepRating, moodRating, notes: notes || null },
  );
  if (writeErr) {
      return {
        name: "log_daily_entry",
        ok: false,
        summary: "Could not save daily logbook entry.",
        args: { sleepRating, moodRating, notes, entryDate },
        result: { error: writeErr },
      };
  }

  const summary = `Logged ${entryDate}${sleepRating !== null ? ` · sleep ${sleepRating}/5` : ""}${
    moodRating !== null ? ` · mood ${moodRating}/5` : ""
  }${notes ? ` · "${notes.slice(0, 80)}"` : ""}`;

  await recordFamilyEvent({
    familyId: ctx.familyId,
    eventType: isNew ? "logbook_entry_created" : "logbook_entry_updated",
    source: ctx.channel,
    severity: "info",
    relatedId: entryId,
    createdBy: ctx.userId,
    payload: { summary, entryDate, sleepRating, moodRating, notes, channel: ctx.channel },
  });

  return {
    name: "log_daily_entry",
    ok: true,
    summary,
    args: { sleepRating, moodRating, notes, entryDate },
    result: { entryId, created: isNew },
  };
}

async function execRecordFamilyEvent(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const summary = typeof args?.summary === "string" ? args.summary.trim().slice(0, 200) : "";
  if (!summary) {
    return {
      name: "record_family_event",
      ok: false,
      summary: "Missing summary for family event.",
      args: {},
      result: {},
    };
  }
  await recordFamilyEvent({
    familyId: ctx.familyId,
    eventType: ctx.channel === "sms" ? "sms_observation" : "chat_observation",
    source: ctx.channel,
    severity: "notable",
    relatedId: null,
    createdBy: ctx.userId,
    payload: { summary, channel: ctx.channel, fromE164: ctx.fromE164 ?? undefined },
  });
  return {
    name: "record_family_event",
    ok: true,
    summary: `Logged: "${summary}"`,
    args: { summary },
    result: {},
  };
}

async function execCreateActivityConcept(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const client = supabaseAdmin as any;
  const label = typeof args?.label === "string" ? args.label.trim().slice(0, 80) : "";
  const activityPrompt =
    typeof args?.activityPrompt === "string" ? args.activityPrompt.trim().slice(0, 500) : "";
  const tags = Array.isArray(args?.tags)
    ? args.tags
        .filter((t: unknown): t is string => typeof t === "string")
        .map((t: string) => t.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 12)
    : [];

  if (!label) {
    return {
      name: "create_activity_concept",
      ok: false,
      summary: "Missing label.",
      args: {},
      result: {},
    };
  }

  const conceptKey = label
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60) || `concept_${Date.now()}`;

  const { data, error } = await client
    .from("activity_concepts")
    .insert({
      family_id: ctx.familyId,
      concept_key: conceptKey,
      label,
      tags,
      activity_prompt: activityPrompt || null,
      created_by: ctx.userId,
      updated_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error || !data) {
    return {
      name: "create_activity_concept",
      ok: false,
      summary: `Could not create concept: ${error?.message ?? "unknown"}`,
      args: { label, tags },
      result: { error: error?.message },
    };
  }

  const summary = `Created activity "${label}"${tags.length ? ` (${tags.join(", ")})` : ""}`;
  await recordFamilyEvent({
    familyId: ctx.familyId,
    eventType: "activity_concept_created",
    source: ctx.channel,
    severity: "notable",
    relatedId: data.id,
    createdBy: ctx.userId,
    payload: { summary, label, tags, channel: ctx.channel },
  });

  return {
    name: "create_activity_concept",
    ok: true,
    summary,
    args: { label, activityPrompt, tags },
    result: { conceptId: data.id, conceptKey },
  };
}

async function findOrCreateConceptByLabel(
  client: any,
  ctx: ToolCtx,
  label: string,
): Promise<{ id: string; label: string; concept_key: string; symbol: string } | null> {
  const trimmed = label.trim();
  if (!trimmed) return null;
  const { data: existing } = await client
    .from("activity_concepts")
    .select("id, label, concept_key")
    .eq("family_id", ctx.familyId)
    .eq("is_deleted", false)
    .ilike("label", `%${trimmed}%`)
    .limit(1)
    .maybeSingle();
  if (existing) {
    return { ...existing, symbol: "__ELIJA_BEAR__" };
  }
  // Auto-create with the stable Elija Bear brand marker.
  const conceptKey =
    trimmed
      .toLowerCase()
      .replace(/[^a-z0-9äöüß]+/gi, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60) || `concept_${Date.now()}`;
  const { data: created, error } = await client
    .from("activity_concepts")
    .insert({
      family_id: ctx.familyId,
      concept_key: conceptKey,
      label: trimmed.slice(0, 80),
      tags: ["agent_added"],
      created_by: ctx.userId,
      updated_by: ctx.userId,
    })
    .select("id, label, concept_key")
    .single();
  if (error || !created) {
    console.error("[bearAgent] auto-create concept failed", error?.message);
    return null;
  }
  await recordFamilyEvent({
    familyId: ctx.familyId,
    eventType: "activity_concept_created",
    source: ctx.channel,
    severity: "info",
    relatedId: created.id,
    createdBy: ctx.userId,
    payload: {
      summary: `Auto-created concept "${created.label}" via bear agent`,
      label: created.label,
      auto: true,
      channel: ctx.channel,
    },
  });
  return { ...created, symbol: "__ELIJA_BEAR__" };
}

async function execAddPlannerItem(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const client = supabaseAdmin as any;
  const conceptLabel = typeof args?.conceptLabel === "string" ? args.conceptLabel.trim() : "";
  const daySegmentRaw = typeof args?.daySegment === "string" ? args.daySegment : "morning";
  const daySegment = ["morning", "late_morning", "noon", "afternoon", "evening"].includes(daySegmentRaw)
    ? daySegmentRaw
    : "morning";
  const startTime = normalizeTime(args?.startTime);

  if (!conceptLabel) {
    return {
      name: "add_planner_item",
      ok: false,
      summary: "Missing conceptLabel.",
      args: {},
      result: {},
    };
  }

  const concept = await findOrCreateConceptByLabel(client, ctx, conceptLabel);
  if (!concept) {
    return {
      name: "add_planner_item",
      ok: false,
      summary: `Could not resolve or create concept "${conceptLabel}".`,
      args: { conceptLabel },
      result: {},
    };
  }

  const { getElijaTodayIso } = await import("@/lib/planner/today");
  const planDate = getElijaTodayIso();

  // Ensure planned_day exists for today.
  const { data: existingDay } = await client
    .from("planned_days")
    .select("id, is_locked")
    .eq("family_id", ctx.familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (existingDay?.is_locked) {
    return {
      name: "add_planner_item",
      ok: false,
      summary: "Today's plan is locked. Unlock it first.",
      args: { conceptLabel, daySegment, startTime },
      result: { locked: true },
    };
  }
  let plannedDayId: string | null = existingDay?.id ?? null;
  if (!plannedDayId) {
    const { data: newDay, error: dayErr } = await client
      .from("planned_days")
      .insert({
        family_id: ctx.familyId,
        plan_date: planDate,
        status: "draft",
        source: "manual",
        created_by: ctx.userId,
        updated_by: ctx.userId,
      })
      .select("id")
      .single();
    if (dayErr || !newDay) {
      return {
        name: "add_planner_item",
        ok: false,
        summary: `Could not create today's plan: ${dayErr?.message ?? "unknown"}`,
        args: { conceptLabel, daySegment, startTime },
        result: { error: dayErr?.message },
      };
    }
    plannedDayId = newDay.id;
  }

  // AI guardrail (Waterfall Engine v2): refuse to schedule activities before
  // the day's effective start (first existing scheduled item). Prevents the
  // Bear from suggesting things while the child is still sleeping.
  if (startTime) {
    const { parseHHMM } = await import("@/lib/planner/waterfall");
    const { data: existingTimes } = await client
      .from("planned_day_items")
      .select("start_time, position, parent_item_id")
      .eq("planned_day_id", plannedDayId)
      .eq("is_deleted", false)
      .is("parent_item_id", null)
      .order("position", { ascending: true })
      .limit(1);
    const firstStart = (existingTimes ?? [])[0]?.start_time as string | undefined;
    const dayStartMin = firstStart ? parseHHMM(firstStart.slice(0, 5)) : null;
    const proposedMin = parseHHMM(startTime.slice(0, 5));
    if (dayStartMin != null && proposedMin != null && proposedMin < dayStartMin) {
      return {
        name: "add_planner_item",
        ok: false,
        summary: `Refused: ${startTime} is before the day's effective start (${firstStart?.slice(0, 5)}). The child is still sleeping.`,
        args: { conceptLabel, daySegment, startTime },
        result: { rejected: "before_day_start", dayStart: firstStart?.slice(0, 5) ?? null },
      };
    }
  }

  // Next position within this planned_day.
  const { data: maxRow } = await client
    .from("planned_day_items")
    .select("position")
    .eq("planned_day_id", plannedDayId)
    .eq("is_deleted", false)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextPosition = ((maxRow?.position as number | undefined) ?? -1) + 1;

  const { data, error } = await client
    .from("planned_day_items")
    .insert({
      planned_day_id: plannedDayId,
      family_id: ctx.familyId,
      position: nextPosition,
      day_segment: daySegment,
      start_time: startTime,
      activity_concept_id: concept.id,
      concept_key: concept.concept_key,
      label: concept.label,
      symbol: concept.symbol,
      min_duration_seconds: 0,
      source: "manual",
      is_locked: true,
    })
    .select("id")
    .single();

  if (error || !data) {
    return {
      name: "add_planner_item",
      ok: false,
      summary: `Could not add to planner: ${error?.message ?? "unknown"}`,
      args: { conceptLabel, daySegment, startTime },
      result: { error: error?.message },
    };
  }

  // Phase: Store-B-only. The legacy planner_items mirror has been removed —
  // the iPad reads planned_day_items directly via getElijaDevicePlannerSnapshot.


  const summary = `Added "${concept.label}" to today (${daySegment}${startTime ? ` @ ${startTime}` : ""})`;
  await recordFamilyEvent({
    familyId: ctx.familyId,
    eventType: "planner_item_added",
    source: ctx.channel,
    severity: "info",
    relatedId: data.id,
    createdBy: ctx.userId,
    payload: { summary, conceptId: concept.id, daySegment, startTime, channel: ctx.channel },
  });

  return {
    name: "add_planner_item",
    ok: true,
    summary,
    args: { conceptLabel, daySegment, startTime },
    result: { plannedDayItemId: data.id, conceptId: concept.id },
  };
}

async function execFillPlannerGaps(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const manualContext =
    typeof args?.manualContext === "string" ? args.manualContext.trim().slice(0, 2000) : "";

  try {
    const { aiFillGapsAsService, ensureBackboneBeforeAiAsService } = await import(
      "./dayPlanCore.server"
    );
    const { getElijaTodayIso } = await import("@/lib/planner/today");
    const planDate = getElijaTodayIso();

    // Resolve a non-null userId (fall back to first admin in family).
    let actorId = ctx.userId;
    if (!actorId) {
      const { data: roles } = await (supabaseAdmin as any)
        .from("user_roles")
        .select("user_id")
        .eq("family_id", ctx.familyId)
        .eq("role", "admin")
        .eq("is_deleted", false)
        .limit(1);
      actorId = (roles?.[0]?.user_id as string | undefined) ?? null;
    }
    if (!actorId) throw new Error("no-admin-user-found");

    // Rule 3 — if the day is empty, lay down a Standardtag backbone first.
    await ensureBackboneBeforeAiAsService(ctx.familyId, actorId, planDate);

    // Rule 2 — strict INSERT-only gap fill. Never deletes/replaces existing items.
    const result = await aiFillGapsAsService(ctx.familyId, actorId, planDate, {
      manualContext,
    });

    if (!result.ok && result.locked) {
      return {
        name: "fill_planner_gaps",
        ok: false,
        summary: "Today's plan is locked. Unlock it first.",
        args: { manualContext },
        result: { locked: true },
      };
    }

    const summary = `Filled ${result.insertedCount} gap(s) on ${planDate} (rejected ${result.rejectedOutsideGapCount} outside windows)${
      manualContext ? ` · brief: "${manualContext.slice(0, 60)}"` : ""
    }`;
    await recordFamilyEvent({
      familyId: ctx.familyId,
      eventType: "agent_fill_planner_gaps",
      source: ctx.channel,
      severity: "info",
      relatedId: null,
      createdBy: ctx.userId,
      payload: {
        summary,
        manualContext,
        planDate,
        channel: ctx.channel,
        gapCount: result.gapCount,
        insertedCount: result.insertedCount,
        rejectedOutsideGapCount: result.rejectedOutsideGapCount,
      },
    });
    return {
      name: "fill_planner_gaps",
      ok: true,
      summary,
      args: { manualContext },
      result: {
        planDate,
        gapCount: result.gapCount,
        insertedCount: result.insertedCount,
        rejectedOutsideGapCount: result.rejectedOutsideGapCount,
      },
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      name: "fill_planner_gaps",
      ok: false,
      summary: `Fill gaps failed: ${detail}`,
      args: { manualContext },
      result: { error: detail },
    };
  }
}

const PROTECTED_ANCHOR_KEYWORDS = ["sondieren", "sondierung", "sonde", "medizin", "medikament"];

function isProtectedAnchorLabel(label: string | null | undefined): boolean {
  if (!label) return false;
  const l = label.toLowerCase();
  return PROTECTED_ANCHOR_KEYWORDS.some((kw) => l.includes(kw));
}

async function execReschedulePlannerItem(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const client = supabaseAdmin as any;
  const conceptLabel = typeof args?.conceptLabel === "string" ? args.conceptLabel.trim() : "";
  const newStartTime = normalizeTime(args?.newStartTime);
  const newDaySegmentRaw =
    typeof args?.newDaySegment === "string" ? args.newDaySegment.trim() : "";
  const newDaySegment =
    newDaySegmentRaw &&
    ["morning", "late_morning", "noon", "afternoon", "evening"].includes(newDaySegmentRaw)
      ? newDaySegmentRaw
      : null;

  if (!conceptLabel) {
    return {
      name: "reschedule_planner_item",
      ok: false,
      summary: "Missing conceptLabel.",
      args: {},
      result: {},
    };
  }
  if (!newStartTime && !newDaySegment) {
    return {
      name: "reschedule_planner_item",
      ok: false,
      summary: "Provide newStartTime or newDaySegment.",
      args: { conceptLabel },
      result: {},
    };
  }

  // Hard guard: medical anchors (Sondieren, Medizin, …) must NOT be moved by the agent.
  if (isProtectedAnchorLabel(conceptLabel)) {
    return {
      name: "reschedule_planner_item",
      ok: false,
      summary: `Refused: "${conceptLabel}" is a protected medical anchor (Sondieren/Medizin). A caregiver must move it manually.`,
      args: { conceptLabel, newStartTime, newDaySegment },
      result: { protected: true },
    };
  }

  // Slice C — Store-B only. Reads/writes `planned_day_items` directly;
  // legacy `planner_items` and the B→A mirror are gone.
  const { getElijaTodayIso } = await import("@/lib/planner/today");
  const planDate = getElijaTodayIso();

  const { data: day } = await client
    .from("planned_days")
    .select("id, is_locked")
    .eq("family_id", ctx.familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();

  if (!day) {
    return {
      name: "reschedule_planner_item",
      ok: false,
      summary: `No plan for today yet — nothing matching "${conceptLabel}".`,
      args: { conceptLabel },
      result: {},
    };
  }
  if (day.is_locked) {
    return {
      name: "reschedule_planner_item",
      ok: false,
      summary: "Today's plan is locked. Unlock it first.",
      args: { conceptLabel, newStartTime, newDaySegment },
      result: { locked: true },
    };
  }

  const { data: items } = await client
    .from("planned_day_items")
    .select("id, activity_concept_id, day_segment, start_time, label")
    .eq("planned_day_id", day.id)
    .eq("family_id", ctx.familyId)
    .eq("is_deleted", false)
    .ilike("label", `%${conceptLabel}%`)
    .order("position", { ascending: true })
    .limit(1);

  const item = (items ?? [])[0];
  if (!item) {
    return {
      name: "reschedule_planner_item",
      ok: false,
      summary: `No item matching "${conceptLabel}" in today's plan.`,
      args: { conceptLabel },
      result: {},
    };
  }

  // Double-check by resolved DB label too (in case the agent passed a partial
  // that resolved into a protected anchor).
  if (isProtectedAnchorLabel(item.label)) {
    return {
      name: "reschedule_planner_item",
      ok: false,
      summary: `Refused: "${item.label}" is a protected medical anchor. A caregiver must move it manually.`,
      args: { conceptLabel, newStartTime, newDaySegment },
      result: { protected: true },
    };
  }

  const update: Record<string, unknown> = {
    updated_by: ctx.userId,
    updated_at: new Date().toISOString(),
    // Take-control semantics — once Bear touches an AI row, freeze it as
    // manual + locked so the regenerator never overwrites it.
    source: "manual",
    is_locked: true,
  };
  if (newStartTime) update.start_time = newStartTime;
  if (newDaySegment) update.day_segment = newDaySegment;

  const { error } = await client
    .from("planned_day_items")
    .update(update)
    .eq("id", item.id)
    .eq("family_id", ctx.familyId);
  if (error) {
    return {
      name: "reschedule_planner_item",
      ok: false,
      summary: `Reschedule failed: ${error.message}`,
      args: { conceptLabel, newStartTime, newDaySegment },
      result: { error: error.message },
    };
  }

  // Slice C — Store B is the single source of truth; no mirror needed.

  const summary = `Moved "${item.label ?? conceptLabel}"${newDaySegment ? ` → ${newDaySegment}` : ""}${
    newStartTime ? ` @ ${newStartTime}` : ""
  }`;

  await recordFamilyEvent({
    familyId: ctx.familyId,
    eventType: "planner_item_rescheduled",
    source: ctx.channel,
    severity: "info",
    relatedId: item.id,
    createdBy: ctx.userId,
    payload: { summary, conceptId: item.activity_concept_id, newDaySegment, newStartTime, channel: ctx.channel },
  });

  return {
    name: "reschedule_planner_item",
    ok: true,
    summary,
    args: { conceptLabel, newStartTime, newDaySegment },
    result: { plannedDayItemId: item.id },
  };
}

async function execQueryRecentLogbook(_args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const client = supabaseAdmin as any;
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data, error } = await client
    .from("daily_logbook_entries")
    .select("entry_date, sleep_rating, mood_rating, notes")
    .eq("family_id", ctx.familyId)
    .eq("is_deleted", false)
    .gte("entry_date", since)
    .order("entry_date", { ascending: false });

  if (error) {
    return {
      name: "query_recent_logbook",
      ok: false,
      summary: "Could not read logbook.",
      args: {},
      result: { error: error.message },
    };
  }
  return {
    name: "query_recent_logbook",
    ok: true,
    summary: `Read ${data?.length ?? 0} logbook entries (last 7 days)`,
    args: {},
    result: { entries: data ?? [] },
  };
}

async function execQueryTodayPlan(_args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const client = supabaseAdmin as any;
  const { getElijaTodayIso } = await import("@/lib/planner/today");
  const planDate = getElijaTodayIso();

  // Phase 2: Store-B only. Read from planned_day_items joined to today's
  // planned_days row. Status is derived from completion / position so we
  // match the iPad's view of the same data.
  const { data: day } = await client
    .from("planned_days")
    .select("id")
    .eq("family_id", ctx.familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();

  if (!day) {
    return {
      name: "query_today_plan",
      ok: true,
      summary: "Read 0 planner items for today",
      args: {},
      result: { items: [] },
    };
  }

  const { data, error } = await client
    .from("planned_day_items")
    .select("id, day_segment, start_time, end_time, position, completed_at, label")
    .eq("planned_day_id", day.id)
    .eq("family_id", ctx.familyId)
    .eq("is_deleted", false)
    .order("position", { ascending: true });

  if (error) {
    return {
      name: "query_today_plan",
      ok: false,
      summary: "Could not read today's plan.",
      args: {},
      result: { error: error.message },
    };
  }

  const items = (data ?? []).map((row: any, idx: number) => ({
    label: row.label,
    daySegment: row.day_segment,
    startTime: row.start_time,
    status: row.completed_at ? "completed" : idx === 0 ? "active" : "queued",
  }));

  return {
    name: "query_today_plan",
    ok: true,
    summary: `Read ${items.length} planner items for today`,
    args: {},
    result: { items },
  };
}

function normalizeIsoDate(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const t = input.trim();
  if (!t) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null;
}

async function execRecallMemory(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const query = typeof args?.query === "string" ? args.query.trim().slice(0, 500) : "";
  if (!query) {
    return {
      name: "recall_memory",
      ok: false,
      summary: "Missing query.",
      args: {},
      result: {},
    };
  }
  const fromDate = normalizeIsoDate(args?.fromDate);
  const toDate = normalizeIsoDate(args?.toDate);
  const limitRaw = Number(args?.limit ?? 4);
  // Agentic Heart Overhaul I — Bear context trim: cap memory hits at 4 and
  // each snippet at 200 chars so the Bear prompt stays lean enough to keep
  // flash-lite latency tight.
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(4, Math.round(limitRaw))) : 4;

  const hits = await fetchRelevantMemoryFor(ctx.familyId, query, {
    limit,
    fromDate,
    toDate,
  });

  const compact = hits.map((h) => ({
    date: h.sourceDate,
    sourceType: h.sourceType,
    similarity: Number(h.similarity.toFixed(3)),
    content: h.content.slice(0, 200),
  }));

  return {
    name: "recall_memory",
    ok: true,
    summary: `Recalled ${hits.length} memory chunk${hits.length === 1 ? "" : "s"} for "${query.slice(0, 60)}"`,
    args: { query, fromDate, toDate, limit },
    result: { hits: compact },
  };
}

function pickStr(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

async function execCreateFutureItem(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const title = pickStr(args?.title);
  if (!title) {
    return { name: "create_future_item", ok: false, summary: "Missing title.", args: {}, result: {} };
  }
  const notes = pickStr(args?.notes) || null;
  const kindRaw = pickStr(args?.kind);
  const priorityRaw = pickStr(args?.priority);
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(pickStr(args?.dueDate)) ? pickStr(args?.dueDate) : null;
  const dueTime = normalizeTime(args?.dueTime);
  const kind = (["todo", "appointment", "reminder", "milestone"] as const).includes(kindRaw as any)
    ? (kindRaw as "todo" | "appointment" | "reminder" | "milestone")
    : "todo";
  const priority = (["low", "normal", "high", "urgent"] as const).includes(priorityRaw as any)
    ? (priorityRaw as "low" | "normal" | "high" | "urgent")
    : "normal";

  try {
    const { createFutureItemRaw } = await import("./futureTimeline.server");
    const item = await createFutureItemRaw({
      familyId: ctx.familyId,
      userId: ctx.userId,
      title,
      notes,
      kind,
      priority,
      dueDate,
      dueTime,
    });
    const when = item.dueDate
      ? `${item.dueDate}${item.dueTime ? ` ${item.dueTime}` : ""}`
      : "no date";
    return {
      name: "create_future_item",
      ok: true,
      summary: `Added ${kind} "${item.title.slice(0, 60)}" (${when}).`,
      args: { title, kind, priority, dueDate, dueTime },
      result: { id: item.id, title: item.title, kind: item.kind, dueDate: item.dueDate, dueTime: item.dueTime },
    };
  } catch (err) {
    return {
      name: "create_future_item",
      ok: false,
      summary: err instanceof Error ? err.message : "create-failed",
      args: { title },
      result: {},
    };
  }
}

async function execUpdateFutureItem(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const itemId = pickStr(args?.itemId);
  if (!itemId) {
    return { name: "update_future_item", ok: false, summary: "Missing itemId.", args: {}, result: {} };
  }
  const patch: Record<string, unknown> = {};
  const title = pickStr(args?.title);
  if (title) patch.title = title;
  const notes = pickStr(args?.notes);
  if (notes) patch.notes = notes;
  const priority = pickStr(args?.priority);
  if (priority && ["low", "normal", "high", "urgent"].includes(priority)) patch.priority = priority;
  const status = pickStr(args?.status);
  if (status && ["pending", "in_progress", "cancelled"].includes(status)) patch.status = status;
  const dd = pickStr(args?.dueDate);
  if (dd === "null") patch.dueDate = null;
  else if (/^\d{4}-\d{2}-\d{2}$/.test(dd)) patch.dueDate = dd;
  const dt = pickStr(args?.dueTime);
  if (dt === "null") patch.dueTime = null;
  else {
    const norm = normalizeTime(dt);
    if (norm) patch.dueTime = norm;
  }

  try {
    const { updateFutureItemRaw } = await import("./futureTimeline.server");
    const item = await updateFutureItemRaw({
      familyId: ctx.familyId,
      userId: ctx.userId,
      itemId,
      patch: patch as any,
    });
    return {
      name: "update_future_item",
      ok: true,
      summary: `Updated "${item.title.slice(0, 60)}".`,
      args: { itemId, ...(patch as Record<string, JsonValue>) },
      result: { id: item.id, title: item.title, status: item.status, dueDate: item.dueDate, dueTime: item.dueTime },
    };
  } catch (err) {
    return {
      name: "update_future_item",
      ok: false,
      summary: err instanceof Error ? err.message : "update-failed",
      args: { itemId },
      result: {},
    };
  }
}

async function execCompleteFutureItem(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const itemId = pickStr(args?.itemId);
  if (!itemId) {
    return { name: "complete_future_item", ok: false, summary: "Missing itemId.", args: {}, result: {} };
  }
  try {
    const { updateFutureItemRaw } = await import("./futureTimeline.server");
    const item = await updateFutureItemRaw({
      familyId: ctx.familyId,
      userId: ctx.userId,
      itemId,
      patch: { status: "completed" },
    });
    return {
      name: "complete_future_item",
      ok: true,
      summary: `Completed "${item.title.slice(0, 60)}".`,
      args: { itemId },
      result: { id: item.id, title: item.title, status: item.status, completedAt: item.completedAt },
    };
  } catch (err) {
    return {
      name: "complete_future_item",
      ok: false,
      summary: err instanceof Error ? err.message : "complete-failed",
      args: { itemId },
      result: {},
    };
  }
}

/* ----- Reminder tools ----- */

/** Convert ISO local Berlin time string ("YYYY-MM-DDTHH:MM[:SS]") to a UTC Date. */
function berlinLocalToDate(isoLocal: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(isoLocal.trim());
  if (!m) {
    const d = new Date(isoLocal);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  // Best-effort: treat as Europe/Berlin. The cron also computes due in Berlin.
  // We store the date+time as-given so the cron can compare in the same TZ.
  const [, y, mo, d, h, mi, s] = m;
  return new Date(`${y}-${mo}-${d}T${h}:${mi}:${s ?? "00"}`);
}

async function resolveLatestReminderForSender(
  familyId: string,
  fromE164: string | null,
  userId: string | null,
): Promise<string | null> {
  const client = supabaseAdmin as any;
  let q = client
    .from("outbound_messages")
    .select("related_reminder_id, sent_at")
    .eq("family_id", familyId)
    .not("related_reminder_id", "is", null)
    .order("sent_at", { ascending: false })
    .limit(1);
  if (fromE164) q = q.eq("phone_e164", fromE164);
  else if (userId) q = q.eq("user_id", userId);
  const { data } = await q;
  return (data?.[0] as { related_reminder_id?: string } | undefined)?.related_reminder_id ?? null;
}

async function resolveRecipients(
  familyId: string,
  recipient: "me" | "partner" | "all",
  ctx: ToolCtx,
): Promise<string[]> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("parent_phone_links")
    .select("user_id, phone_e164")
    .eq("family_id", familyId)
    .eq("is_deleted", false);
  const all = ((data ?? []) as Array<{ user_id: string | null; phone_e164: string }>).filter(
    (r) => !!r.user_id,
  );
  const meId = ctx.userId;
  if (recipient === "all") return all.map((r) => r.user_id as string);
  if (recipient === "me") return meId ? [meId] : [];
  // partner = anyone who is NOT the sender
  return all.map((r) => r.user_id as string).filter((id) => id !== meId);
}

async function execScheduleReminder(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const title = pickStr(args?.title);
  if (!title) {
    return { name: "schedule_reminder", ok: false, summary: "Missing title.", args: {}, result: {} };
  }
  const whenIso = pickStr(args?.whenIso);
  const target = berlinLocalToDate(whenIso);
  if (!target) {
    return { name: "schedule_reminder", ok: false, summary: "Invalid whenIso.", args: { whenIso }, result: {} };
  }
  const recipientRaw = pickStr(args?.recipient) || "me";
  const recipient = (["me", "partner", "all"] as const).includes(recipientRaw as any)
    ? (recipientRaw as "me" | "partner" | "all")
    : "me";
  const channelRaw = pickStr(args?.channel) || "both";
  const baseChannel = (["sms", "web", "both"] as const).includes(channelRaw as any)
    ? (channelRaw as "sms" | "web" | "both")
    : "both";
  // Keyword detection: if the parent's prompt says "sms"/"text"/"message"/
  // "schreib" and the model defaulted to "web", promote to sms/both.
  const { inferChannelFromPrompt } = await import("./outboundSms.logic");
  const channel = inferChannelFromPrompt({
    prompt: ctx.userPrompt ?? null,
    modelChannel: baseChannel,
    fallback: baseChannel,
  });

  const repeatUntilDone = !!args?.repeatUntilDone;
  const notes = pickStr(args?.notes) || null;

  const recipientUserIds = await resolveRecipients(ctx.familyId, recipient, ctx);
  const dueDate = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(target.getDate()).padStart(2, "0")}`;
  const dueTime = `${String(target.getHours()).padStart(2, "0")}:${String(target.getMinutes()).padStart(2, "0")}`;

  try {
    const { createFutureItemRaw } = await import("./futureTimeline.server");
    const item = await createFutureItemRaw({
      familyId: ctx.familyId,
      userId: ctx.userId,
      title,
      notes,
      kind: "reminder",
      priority: "normal",
      dueDate,
      dueTime,
      recipientUserIds,
      channel,
      repeatUntilDone,
      source: ctx.channel === "sms" ? "sms" : "web",
    });
    return {
      name: "schedule_reminder",
      ok: true,
      summary: `Reminder set: "${title.slice(0, 60)}" on ${dueDate} ${dueTime} → ${recipient} via ${channel}.`,
      args: { title, whenIso, recipient, channel, repeatUntilDone },
      result: { id: item.id, dueDate, dueTime },
    };
  } catch (err) {
    return {
      name: "schedule_reminder",
      ok: false,
      summary: err instanceof Error ? err.message : "schedule-failed",
      args: { title, whenIso },
      result: {},
    };
  }
}

async function execSnoozeReminder(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  let reminderId = pickStr(args?.reminderId);
  if (!reminderId) {
    const found = await resolveLatestReminderForSender(ctx.familyId, ctx.fromE164, ctx.userId);
    if (!found) {
      return { name: "snooze_reminder", ok: false, summary: "No recent reminder to snooze.", args: {}, result: {} };
    }
    reminderId = found;
  }
  const whenIso = pickStr(args?.whenIso);
  const relativeMinutes = Number(args?.relativeMinutes ?? 0) || 0;
  let target: Date | null = null;
  if (whenIso) target = berlinLocalToDate(whenIso);
  if (!target && relativeMinutes > 0) target = new Date(Date.now() + relativeMinutes * 60_000);
  if (!target) {
    return { name: "snooze_reminder", ok: false, summary: "No new time.", args: {}, result: {} };
  }

  try {
    const { snoozeReminderRaw } = await import("./futureTimeline.server");
    const res = await snoozeReminderRaw({
      familyId: ctx.familyId,
      userId: ctx.userId,
      reminderId,
      whenIso: target.toISOString(),
    });
    return {
      name: "snooze_reminder",
      ok: true,
      summary: `Snoozed until ${res.dueDate} ${res.dueTime ?? ""}.`,
      args: { reminderId, whenIso, relativeMinutes },
      result: { id: res.id, dueDate: res.dueDate, dueTime: res.dueTime },
    };
  } catch (err) {
    return {
      name: "snooze_reminder",
      ok: false,
      summary: err instanceof Error ? err.message : "snooze-failed",
      args: { reminderId },
      result: {},
    };
  }
}

async function execCancelReminder(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  let reminderId = pickStr(args?.reminderId);
  if (!reminderId) {
    const found = await resolveLatestReminderForSender(ctx.familyId, ctx.fromE164, ctx.userId);
    if (!found) {
      return { name: "cancel_reminder", ok: false, summary: "No recent reminder to cancel.", args: {}, result: {} };
    }
    reminderId = found;
  }
  try {
    const { cancelReminderRaw } = await import("./futureTimeline.server");
    await cancelReminderRaw({
      familyId: ctx.familyId,
      userId: ctx.userId,
      reminderId,
    });
    return {
      name: "cancel_reminder",
      ok: true,
      summary: "Reminder cancelled.",
      args: { reminderId },
      result: { id: reminderId },
    };
  } catch (err) {
    return {
      name: "cancel_reminder",
      ok: false,
      summary: err instanceof Error ? err.message : "cancel-failed",
      args: { reminderId },
      result: {},
    };
  }
}

async function execListActiveReminders(_args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  try {
    const { listActiveRemindersRaw } = await import("./futureTimeline.server");
    const items = await listActiveRemindersRaw({ familyId: ctx.familyId, limit: 20 });
    return {
      name: "list_active_reminders",
      ok: true,
      summary: `${items.length} active reminder(s).`,
      args: {},
      result: {
        items: items.map((i) => ({
          id: i.id,
          title: i.title,
          dueDate: i.dueDate,
          dueTime: i.dueTime,
        })) as unknown as JsonValue,
      },
    };
  } catch (err) {
    return {
      name: "list_active_reminders",
      ok: false,
      summary: err instanceof Error ? err.message : "list-failed",
      args: {},
      result: {},
    };
  }
}

async function execListHealthMetricKeys(_args: any, _ctx: ToolCtx): Promise<BearToolTrace> {
  const keys = await listHealthMetricKeysForAgent();
  return {
    name: "list_health_metric_keys",
    ok: true,
    summary: `Listed ${keys.length} health metric keys`,
    args: {},
    result: { keys },
  };
}

export function normalizeHealthQueryArgs(args: any): {
  metricKey: string;
  fromDate: string | null;
  toDate: string | null;
  limit: number;
} {
  const metricKey = typeof args?.metricKey === "string" ? args.metricKey.trim().toLowerCase() : "";
  const fromRaw = typeof args?.fromDate === "string" ? args.fromDate.trim() : "";
  const toRaw = typeof args?.toDate === "string" ? args.toDate.trim() : "";
  const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(fromRaw) ? fromRaw : null;
  const toDate = /^\d{4}-\d{2}-\d{2}$/.test(toRaw) ? toRaw : null;
  const limitRaw = Number(args?.limit ?? 10);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(30, Math.round(limitRaw))) : 10;
  return { metricKey, fromDate, toDate, limit };
}

async function execQueryHealthObservations(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const { metricKey, fromDate, toDate, limit } = normalizeHealthQueryArgs(args);
  if (!metricKey) {
    return {
      name: "query_health_observations",
      ok: false,
      summary: "Missing metricKey.",
      args: {},
      result: {},
    };
  }
  const res = await queryHealthObservationsForAgent({
    familyId: ctx.familyId,
    metricKey,
    fromDate,
    toDate,
    limit,
  });
  if (!res.ok) {
    return {
      name: "query_health_observations",
      ok: false,
      summary: `Could not read ${metricKey}: ${res.error}`,
      args: { metricKey, fromDate, toDate, limit },
      result: { error: res.error },
    };
  }
  return {
    name: "query_health_observations",
    ok: true,
    summary: `Read ${res.rows.length} ${metricKey} row${res.rows.length === 1 ? "" : "s"}`,
    args: { metricKey, fromDate, toDate, limit },
    result: { rows: res.rows },
  };
}

async function execLogHealthObservation(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const metricKey = typeof args?.metricKey === "string" ? args.metricKey.trim().toLowerCase() : "";
  const valueNumeric = Number(args?.valueNumeric);
  const unitRaw = typeof args?.unit === "string" ? args.unit.trim() : "";
  const obsRaw = typeof args?.observedAt === "string" ? args.observedAt.trim() : "";
  const notesRaw = typeof args?.notes === "string" ? args.notes.trim() : "";
  if (!metricKey || !Number.isFinite(valueNumeric)) {
    return {
      name: "log_health_observation",
      ok: false,
      summary: "Missing metricKey or valueNumeric.",
      args: {},
      result: {},
    };
  }
  const res = await logHealthObservationForAgent({
    familyId: ctx.familyId,
    userId: ctx.userId,
    metricKey,
    valueNumeric,
    unit: unitRaw || null,
    observedAt: obsRaw || null,
    notes: notesRaw || null,
  });
  if (!res.ok) {
    return {
      name: "log_health_observation",
      ok: false,
      summary: `Could not log ${metricKey}: ${res.error}`,
      args: { metricKey, valueNumeric },
      result: { error: res.error },
    };
  }
  return {
    name: "log_health_observation",
    ok: true,
    summary: `Logged ${metricKey} ${valueNumeric}${unitRaw ? ` ${unitRaw}` : ""}`,
    args: { metricKey, valueNumeric, unit: unitRaw, observedAt: obsRaw, notes: notesRaw },
    result: { observationId: res.observationId },
  };
}

async function execMedicalContext(args: any, ctx: ToolCtx): Promise<BearToolTrace> {
  const { metricKey, lookbackDays } = normalizeMedicalContextArgs(args);
  if (!metricKey) {
    return {
      name: "medical_context",
      ok: false,
      summary: "Missing metricKey.",
      args: {},
      result: {},
    };
  }
  const context = await buildMedicalContext({
    familyId: ctx.familyId,
    metricKey,
    lookbackDays,
  });
  const proposalId = await maybeFileMedicalTrendProposal({
    familyId: ctx.familyId,
    ctx: context,
    createdBy: ctx.userId,
  });
  return {
    name: "medical_context",
    ok: true,
    summary: `Built medical context for ${metricKey} (${context.observations.length} obs, ${context.documents.length} docs)${
      proposalId ? ` · filed trend alert proposal` : ""
    }. ALWAYS cite origin_label + date in your reply; NEVER invent numbers; remind the parent this is informational, not medical advice.`,
    args: { metricKey, lookbackDays },
    result: {
      formatted: formatMedicalContextForPrompt(context),
      proposalId: proposalId ?? null,
      trend: context.trend as unknown as JsonValue,
    },
  };
}

async function executeTool(name: string, args: any, ctx: ToolCtx): Promise<BearToolTrace> {

  switch (name) {
    case "log_daily_entry":
      return execLogDailyEntry(args, ctx);
    case "record_family_event":
      return execRecordFamilyEvent(args, ctx);
    case "create_activity_concept":
      return execCreateActivityConcept(args, ctx);
    case "add_planner_item":
      return execAddPlannerItem(args, ctx);
    case "fill_planner_gaps":
      return execFillPlannerGaps(args, ctx);
    case "reschedule_planner_item":
      return execReschedulePlannerItem(args, ctx);
    case "query_recent_logbook":
      return execQueryRecentLogbook(args, ctx);
    case "query_today_plan":
      return execQueryTodayPlan(args, ctx);
    case "recall_memory":
      return execRecallMemory(args, ctx);
    case "create_future_item":
      return execCreateFutureItem(args, ctx);
    case "update_future_item":
      return execUpdateFutureItem(args, ctx);
    case "complete_future_item":
      return execCompleteFutureItem(args, ctx);
    case "schedule_reminder":
      return execScheduleReminder(args, ctx);
    case "snooze_reminder":
      return execSnoozeReminder(args, ctx);
    case "cancel_reminder":
      return execCancelReminder(args, ctx);
    case "list_active_reminders":
      return execListActiveReminders(args, ctx);
    case "list_health_metric_keys":
      return execListHealthMetricKeys(args, ctx);
    case "query_health_observations":
      return execQueryHealthObservations(args, ctx);
    case "log_health_observation":
      return execLogHealthObservation(args, ctx);
    case "medical_context":
      return execMedicalContext(args, ctx);
    default:
      return {
        name,
        ok: false,
        summary: `Unknown tool ${name}`,
        args: {},
        result: {},
      };
  }
}

// =============================================================================
// Main entry
// =============================================================================

function truncateForChannel(text: string, channel: BearChannel): string {
  const cleaned = text.replace(/\u0000/g, "").trim();
  if (channel === "sms") {
    const oneLine = cleaned.replace(/\s+/g, " ");
    if (oneLine.length <= 320) return oneLine;
    return oneLine.slice(0, 319).trimEnd() + "…";
  }
  if (cleaned.length <= 4000) return cleaned;
  return cleaned.slice(0, 3999).trimEnd() + "…";
}

export async function runBearAgent(input: BearAgentInput): Promise<BearAgentResult> {
  const apiKey = process.env.LOVABLE_API_KEY;
  const fallback: BearAgentResult = {
    reply:
      input.channel === "sms"
        ? "ElijaOS AI is offline right now. Please try again shortly."
        : "I'm offline right now — try again in a minute.",
    toolCalls: [],
    coreId: null,
    proposalId: null,
  };
  if (!apiKey) return fallback;

  // Resolve caregiver context (so the Bear knows the relationship to the child).
  let caregiver = null;
  try {
    if (input.userId) {
      caregiver = await getCaregiverByUserId(input.familyId, input.userId);
    }
    if (!caregiver && input.fromE164) {
      caregiver = await getCaregiverByPhoneE164(input.fromE164);
    }
  } catch (err) {
    console.error("[bearAgent] caregiver lookup failed", err);
  }
  const caregiverBlock = buildCaregiverPromptBlock(caregiver);

  const { prompt: basePrompt, coreId } = await composeSystemPrompt(
    input.familyId,
    buildTaskPrompt(input.channel),
    { caregiverBlock },
  );
  // Reply in the reader's chosen app language (profile), German by default.
  let readerLocale: string | null = null;
  try {
    if (input.userId) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data } = await (supabaseAdmin as any).from("profiles").select("locale").eq("id", input.userId).maybeSingle();
      readerLocale = (data?.locale as string | null) ?? null;
    }
  } catch {
    readerLocale = null;
  }
  const systemPrompt = `${basePrompt}\n\n${replyLanguageInstruction(readerLocale)}`;

  // Build the conversation: history (oldest→newest) then the latest user line.
  const messages: Array<Record<string, unknown>> = [
    { role: "system", content: systemPrompt },
  ];
  for (const m of input.history) {
    if (m.role === "system") {
      messages.push({ role: "system", content: m.body });
    } else if (m.role === "ai") {
      messages.push({ role: "assistant", content: m.body });
    } else {
      const label = m.authorName ? `[${m.authorName}${m.source ? ` via ${m.source}` : ""}]` : "";
      messages.push({ role: "user", content: label ? `${label}\n${m.body}` : m.body });
    }
  }
  const latestLabel = input.authorLabel
    ? `[${input.authorLabel} via ${input.channel}]`
    : `[${input.channel}]`;
  messages.push({ role: "user", content: `${latestLabel}\n${input.latestUserMessage}` });

  const ctx: ToolCtx = {
    familyId: input.familyId,
    userId: input.userId,
    channel: input.channel,
    fromE164: input.fromE164 ?? null,
    userPrompt: input.latestUserMessage ?? null,
  };


  const toolTraces: BearToolTrace[] = [];
  let replyText = fallback.reply;

  async function callGateway(includeTools: boolean) {
    return aiGatewayFetch(AI_GATEWAY_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: AGENT_MODEL,
        messages,
        ...(includeTools ? { tools: TOOLS, tool_choice: "auto" } : {}),
      }),
    }, { familyId: input.familyId, moduleSlug: "bear_chat", trigger: "user" });
  }

  try {
    const first = await callGateway(true);
    if (!first.ok) {
      const status = first.status;
      let bodyText = "";
      try { bodyText = await first.text(); } catch { /* ignore */ }
      console.error("[bear-agent] gateway error r1", {
        status,
        statusText: first.statusText,
        body: bodyText.slice(0, 1000),
      });
      if (status === 429) replyText = "I'm a little overloaded — try again in a minute.";
      else if (status === 402)
        replyText = "ElijaOS AI is out of credits for now. Please check the app.";
    } else {
      const data = (await first.json()) as {
        choices?: Array<{
          message?: {
            content?: string;
            tool_calls?: Array<{
              id: string;
              function?: { name?: string; arguments?: string | unknown };
            }>;
          };
        }>;
      };
      const msg = data.choices?.[0]?.message;
      const toolCalls = msg?.tool_calls ?? [];

      if (toolCalls.length > 0) {
        messages.push({
          role: "assistant",
          content: msg?.content ?? "",
          tool_calls: toolCalls,
        });

        for (const tc of toolCalls) {
          const name = tc.function?.name ?? "";
          let parsed: any = {};
          try {
            const raw = tc.function?.arguments;
            parsed = typeof raw === "string" ? JSON.parse(raw) : (raw ?? {});
          } catch {
            parsed = {};
          }
          const trace = await executeTool(name, parsed, ctx);
          toolTraces.push(trace);
          messages.push({
            role: "tool",
            tool_call_id: tc.id,
            name,
            content: JSON.stringify({ ok: trace.ok, summary: trace.summary, ...trace.result }),
          });
        }

        const second = await callGateway(false);
        if (second.ok) {
          const data2 = (await second.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const raw2 = data2.choices?.[0]?.message?.content?.trim();
          if (raw2) replyText = truncateForChannel(raw2, input.channel);
          else if (toolTraces.every((r) => r.ok))
            replyText =
              input.channel === "sms"
                ? "Noted in his history. I am watching over him."
                : "Done — I noted it in his history. I am watching over him.";
        } else {
          replyText = toolTraces.every((r) => r.ok)
            ? "Noted. I am watching over him."
            : "I tried to act on that but something failed. Please try in the app.";
        }
      } else {
        const raw = msg?.content?.trim();
        if (raw) replyText = truncateForChannel(raw, input.channel);
      }
    }
  } catch (err) {
    console.error("[bear-agent] fetch failed", err);
  }

  // Persist a single ai_proposals row capturing this agent turn for audit.
  let proposalId: string | null = null;
  try {
    const { data } = await (supabaseAdmin as any)
      .from("ai_proposals")
      .insert({
        family_id: input.familyId,
        source: input.channel === "sms" ? "sms_inbound" : "web_chat",
        task: input.channel === "sms" ? "sms_reply" : "chat_reply",
        target_type: input.channel === "sms" ? "sms" : "chat",
        target_id: null,
        input_payload: {
          channel: input.channel,
          fromE164: input.fromE164 ?? null,
          body: input.latestUserMessage,
        },
        proposed_patch: {
          reply: replyText,
          toolCalls: toolTraces.map((t) => ({
            name: t.name,
            ok: t.ok,
            summary: t.summary,
          })),
        },
        rationale: null,
        model: AGENT_MODEL,
        status: "accepted",
        core_identity_id: coreId,
      })
      .select("id")
      .single();
    proposalId = data?.id ?? null;
  } catch (err) {
    console.error("[bear-agent] proposal write failed", err);
  }

  return { reply: replyText, toolCalls: toolTraces, coreId, proposalId };
}
