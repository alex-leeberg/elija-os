/**
 * Step 6/7 — Daily-reminder parsing & gating.
 *
 * Hardcoded list of fields the Bear demands per day (v1):
 *   sleep, mood, notes
 * Bowel is captured opportunistically but does NOT block ack.
 *
 * Rule 2 (web ack): only acknowledge in chat if the L1 web reminder was sent
 * for the family today and we haven't yet posted a chat ack for it.
 *
 * Rule 3 (sms ack): only acknowledge over SMS if an L2 SMS reminder was sent
 * to *that specific recipient* today and we haven't yet sms-acked them.
 * Web-app writes never SMS-ack. The reply is unicast to the original sender
 * via TwiML — never broadcast.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { aiGatewayFetch, AI_CHAT_URL } from "@/server/aiGateway.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { recordFamilyEvent } from "./familyEvents.server";

export const REQUIRED_DAILY_FIELDS = ["sleep", "mood", "notes"] as const;
export type RequiredDailyField = (typeof REQUIRED_DAILY_FIELDS)[number];

export type ParsedDailyLog = {
  isDailyLog: boolean;
  sleep: number | null;
  mood: number | null;
  bowel: number | null;
  notes: string | null;
};

const LOVABLE_AI_URL = AI_CHAT_URL;
const PARSER_MODEL = "google/gemini-2.5-flash";

const PARSE_TOOL = {
  type: "function" as const,
  function: {
    name: "record_daily_log",
    description:
      "Extract a parent's daily log values from a free-form SMS. " +
      "Numeric fields use a 1-5 scale (1 = poor, 5 = excellent). " +
      "Set isDailyLog=false if the SMS clearly is not a daily log " +
      "(greeting, question, off-topic).",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        isDailyLog: { type: "boolean" },
        sleep: { type: ["integer", "null"], minimum: 1, maximum: 5 },
        mood: { type: ["integer", "null"], minimum: 1, maximum: 5 },
        bowel: { type: ["integer", "null"], minimum: 1, maximum: 5 },
        notes: { type: ["string", "null"], maxLength: 600 },
      },
      required: ["isDailyLog", "sleep", "mood", "bowel", "notes"],
    },
  },
};

const SYSTEM_PROMPT = [
  "You are the Bear SMS parser for a family-care app.",
  "Convert one SMS message into a structured daily log entry.",
  "Use a 1-5 scale where 1 is very poor and 5 is excellent.",
  "If the parent writes things like 'sleep 4', map sleep=4.",
  "Free-text observations belong in 'notes'.",
  "Never invent values: leave fields null when unstated.",
  "Set isDailyLog=false for greetings, questions, or unrelated chatter.",
].join(" ");

/**
 * Best-effort AI parse of an inbound SMS. Returns isDailyLog=false on any
 * error or budget issue so the caller falls back to the conversational agent.
 */
export async function parseDailyLogSms(body: string): Promise<ParsedDailyLog> {
  const empty: ParsedDailyLog = {
    isDailyLog: false,
    sleep: null,
    mood: null,
    bowel: null,
    notes: null,
  };
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) return empty;
  if (!body.trim()) return empty;

  try {
    const res = await aiGatewayFetch(LOVABLE_AI_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: PARSER_MODEL,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: body.slice(0, 1200) },
        ],
        tools: [PARSE_TOOL],
        tool_choice: { type: "function", function: { name: "record_daily_log" } },
      }),
    }, { familyId: null, purpose: "system" });
    if (!res.ok) {
      console.error("[daily-reminders] AI parser HTTP error", res.status);
      return empty;
    }
    const json = (await res.json()) as any;
    const args = json?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    if (!args) return empty;
    const parsed = JSON.parse(args) as Partial<ParsedDailyLog>;
    return {
      isDailyLog: Boolean(parsed.isDailyLog),
      sleep: clamp1to5(parsed.sleep),
      mood: clamp1to5(parsed.mood),
      bowel: clamp1to5(parsed.bowel),
      notes: typeof parsed.notes === "string" ? parsed.notes.trim().slice(0, 600) || null : null,
    };
  } catch (err) {
    console.error("[daily-reminders] AI parser failed", err);
    return empty;
  }
}

function clamp1to5(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  const n = Math.round(v);
  if (n < 1 || n > 5) return null;
  return n;
}

/* ------------------------------------------------------------------ */
/* Apply parsed log to daily_metric_entries (one upsert per non-null) */
/* ------------------------------------------------------------------ */

export async function applyParsedLog(input: {
  familyId: string;
  userId: string;
  entryDate: string;
  parsed: ParsedDailyLog;
}): Promise<{ writtenKinds: Array<"sleep" | "mood" | "notes" | "bowel"> }> {
  const client = supabaseAdmin as any;
  const written: Array<"sleep" | "mood" | "notes" | "bowel"> = [];

  const rows: Array<{ kind: "sleep" | "mood" | "notes" | "bowel"; numeric: number | null; text: string | null }> = [];
  if (input.parsed.sleep !== null) rows.push({ kind: "sleep", numeric: input.parsed.sleep, text: null });
  if (input.parsed.mood !== null) rows.push({ kind: "mood", numeric: input.parsed.mood, text: null });
  if (input.parsed.bowel !== null) rows.push({ kind: "bowel", numeric: input.parsed.bowel, text: null });
  if (input.parsed.notes) rows.push({ kind: "notes", numeric: null, text: input.parsed.notes });

  for (const row of rows) {
    const { error } = await client
      .from("daily_metric_entries")
      .upsert(
        {
          family_id: input.familyId,
          entry_date: input.entryDate,
          metric_kind: row.kind,
          value_numeric: row.numeric,
          value_text: row.text,
          metadata: { source: "sms" },
          created_by: input.userId,
          updated_by: input.userId,
          is_deleted: false,
        },
        { onConflict: "family_id,entry_date,metric_kind,created_by" },
      );
    if (!error) written.push(row.kind);
  }

  if (written.length > 0) {
    await recordFamilyEvent({
      familyId: input.familyId,
      eventType: "daily_metric_entry_upserted",
      source: "sms",
      severity: "info",
      relatedId: null,
      createdBy: input.userId,
      payload: {
        summary: `SMS daily log: ${written.join(", ")} for ${input.entryDate}`,
        entryDate: input.entryDate,
        kinds: written,
      },
    });
  }
  return { writtenKinds: written };
}

/* ------------------------------------------------------------------ */
/* Gating helpers — atomic claims                                      */
/* ------------------------------------------------------------------ */

/**
 * Atomic claim of the per-recipient SMS ack (Rule 3).
 * Returns true if the L2 SMS reminder was sent to this user today AND we
 * haven't already sms-acked them. Inserts the ack row on success.
 */
export async function claimSmsAckIfDue(
  familyId: string,
  recipientUserId: string,
  date: string,
): Promise<boolean> {
  const client = supabaseAdmin as any;
  const { data: l2 } = await client
    .from("daily_reminder_state")
    .select("recipient_user_id")
    .eq("family_id", familyId)
    .eq("target_date", date)
    .eq("level", 2)
    .eq("channel", "sms")
    .eq("recipient_user_id", recipientUserId)
    .maybeSingle();
  if (!l2) return false;

  const { data: existing } = await client
    .from("daily_reminder_state")
    .select("recipient_user_id")
    .eq("family_id", familyId)
    .eq("target_date", date)
    .eq("channel", "sms_ack")
    .eq("recipient_user_id", recipientUserId)
    .maybeSingle();
  if (existing) return false;

  const { error } = await client.from("daily_reminder_state").insert({
    family_id: familyId,
    target_date: date,
    level: 2,
    channel: "sms_ack",
    recipient_user_id: recipientUserId,
    metadata: { source: "sms_inbound" },
  });
  return !error;
}

/**
 * Idempotent claim of the family-wide L1 web reminder (Rule 2).
 * Returns true if the row was newly inserted (cron should post the chat
 * message), false if today's L1 already exists.
 */
export async function claimWebL1IfDue(familyId: string, date: string): Promise<boolean> {
  const client = supabaseAdmin as any;
  const { data: existing } = await client
    .from("daily_reminder_state")
    .select("recipient_user_id")
    .eq("family_id", familyId)
    .eq("target_date", date)
    .eq("level", 1)
    .eq("channel", "web")
    .maybeSingle();
  if (existing) return false;

  const { error } = await client.from("daily_reminder_state").insert({
    family_id: familyId,
    target_date: date,
    level: 1,
    channel: "web",
    recipient_user_id: null,
    metadata: { source: "cron" },
  });
  return !error;
}

/**
 * Compose the dynamic follow-up SMS body when REQUIRED fields are still
 * missing for the day after this parse.
 */
export function buildMissingFieldsReply(
  written: Array<"sleep" | "mood" | "notes" | "bowel">,
  alreadyToday: Array<"sleep" | "mood" | "notes" | "bowel">,
  adminName: string | null,
): string {
  const have = new Set<string>([...written, ...alreadyToday]);
  const missing = REQUIRED_DAILY_FIELDS.filter((f) => !have.has(f));
  const greet = adminName ? `Danke ${adminName}` : "Danke";
  if (missing.length === 0) return `${greet} — alles eingetragen.`;
  const labels: Record<RequiredDailyField, string> = {
    sleep: "Schlaf (1-5)",
    mood: "Stimmung (1-5)",
    notes: "Notiz",
  };
  const ask = missing.map((f) => labels[f]).join(", ");
  return `${greet} — fehlt noch: ${ask}.`;
}

/**
 * Returns kinds already logged today by ANY admin (used to compute "missing").
 */
export async function listKindsLoggedToday(
  familyId: string,
  date: string,
): Promise<Array<"sleep" | "mood" | "notes" | "bowel">> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("daily_metric_entries")
    .select("metric_kind")
    .eq("family_id", familyId)
    .eq("entry_date", date)
    .eq("is_deleted", false);
  const set = new Set<string>();
  for (const row of (data ?? []) as any[]) set.add(row.metric_kind);
  return Array.from(set) as Array<"sleep" | "mood" | "notes" | "bowel">;
}
