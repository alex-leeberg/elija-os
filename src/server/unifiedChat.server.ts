/**
 * Phase 7 — Unified Bear chat server helpers.
 * Server-only writes to `unified_messages` (RLS allows only SELECT to clients).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { runBearAgent, type BearAgentMessage, type BearToolTrace, type JsonValue } from "./bearAgent.server";
import { recordFamilyEvent } from "./familyEvents.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import { DOC_MENTION_RE } from "@/lib/medical/docMentions";
import { DEMO_CHAT_INTERCEPT, DEMO_CHAT_INTERCEPT_MARKER } from "@/lib/demo/demoChat";
import { isDemoSandboxFamily } from "@/lib/demo/sandboxPolicy";

async function buildMentionContextBlock(familyId: string, body: string): Promise<string | null> {
  const ids = new Set<string>();
  const re = new RegExp(DOC_MENTION_RE.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) ids.add(m[2]);
  if (!ids.size) return null;
  const { data } = await (supabaseAdmin as any)
    .from("documents_registry")
    .select("id, title, document_type, document_date, metadata")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .in("id", Array.from(ids));
  if (!data?.length) return null;
  const parts: string[] = ["# REFERENCED DOCUMENTS"];
  for (const r of data as any[]) {
    const meta = (r.metadata as Record<string, unknown>) ?? {};
    const summary = typeof meta.summary === "string" ? meta.summary : null;
    const ocr = typeof meta.ocr_text === "string" ? meta.ocr_text.slice(0, 4000) : null;
    parts.push(
      `\n## ${r.title} (id=${r.id})\n` +
        `Type: ${r.document_type ?? "unknown"} · Date: ${r.document_date ?? "n/a"}\n` +
        (summary ? `Summary: ${summary}\n` : "") +
        (ocr ? `\nExcerpt:\n${ocr}\n` : ""),
    );
  }
  return parts.join("\n");
}

export type UnifiedMessageRow = {
  id: string;
  familyId: string;
  userId: string | null;
  senderType: "parent" | "ai" | "system";
  source: "web" | "sms" | "system";
  body: string;
  occurredAt: string;
  smsMessageId: string | null;
  aiProposalId: string | null;
  coreIdentityId: string | null;
  inReplyToId: string | null;
  toolCalls: BearToolTrace[];
  messageClass: "conversation" | "command" | "system_ack";
  metadata: { [key: string]: JsonValue };
};

function rowToMessage(row: any): UnifiedMessageRow {
  return {
    id: row.id,
    familyId: row.family_id,
    userId: row.user_id ?? null,
    senderType: row.sender_type,
    source: row.source,
    body: row.body,
    occurredAt: row.occurred_at,
    smsMessageId: row.sms_message_id ?? null,
    aiProposalId: row.ai_proposal_id ?? null,
    coreIdentityId: row.core_identity_id ?? null,
    inReplyToId: row.in_reply_to_id ?? null,
    toolCalls: Array.isArray(row.tool_calls) ? (row.tool_calls as BearToolTrace[]) : [],
    messageClass: (row.message_class as "conversation" | "command" | "system_ack") ?? "conversation",
    metadata: (row.metadata ?? {}) as { [key: string]: JsonValue },
  };
}

export type ListUnifiedMessagesInput = {
  accessToken: string;
  year: number;
  limit?: number;
  beforeOccurredAt?: string | null;
};

export type ListUnifiedMessagesResult = {
  messages: UnifiedMessageRow[];
  nextCursor: string | null;
  availableYears: number[];
};

export async function listUnifiedMessages(
  input: ListUnifiedMessagesInput,
): Promise<ListUnifiedMessagesResult> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const limit = Math.min(200, Math.max(1, input.limit ?? 100));
  const start = new Date(Date.UTC(input.year, 0, 1)).toISOString();
  const end = new Date(Date.UTC(input.year + 1, 0, 1)).toISOString();

  let q = (supabaseAdmin as any)
    .from("unified_messages")
    .select(
      "id, family_id, user_id, sender_type, source, body, occurred_at, sms_message_id, ai_proposal_id, core_identity_id, in_reply_to_id, tool_calls, message_class, metadata",
    )
    .eq("family_id", admin.familyId)
    .gte("occurred_at", start)
    .lt("occurred_at", end)
    .order("occurred_at", { ascending: false })
    .limit(limit + 1);
  if (input.beforeOccurredAt) q = q.lt("occurred_at", input.beforeOccurredAt);

  const { data, error } = await q;
  if (error) throw new Error("unified-list-failed");
  const rows = (data ?? []) as any[];
  const hasMore = rows.length > limit;
  const trimmed = hasMore ? rows.slice(0, limit) : rows;
  const messages = trimmed.map(rowToMessage);

  // Available years derived from min(occurred_at) to current year.
  const { data: minRow } = await (supabaseAdmin as any)
    .from("unified_messages")
    .select("occurred_at")
    .eq("family_id", admin.familyId)
    .order("occurred_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  const currentYear = new Date().getUTCFullYear();
  const minYear = minRow?.occurred_at
    ? new Date(minRow.occurred_at).getUTCFullYear()
    : currentYear;
  const availableYears: number[] = [];
  for (let y = currentYear; y >= minYear; y--) availableYears.push(y);

  return {
    messages,
    nextCursor: hasMore ? messages[messages.length - 1].occurredAt : null,
    availableYears,
  };
}

/**
 * Append a parent web-chat message + run the Bear agent + persist its reply.
 * Returns both rows so the UI can settle the optimistic update.
 */
export type ChatClientContextInput = {
  route?: string;
  view?: string;
  focusDate?: string | null;
  selectedItemId?: string | null;
  viewportTs?: string;
};

export type PostWebMessageInput = {
  accessToken: string;
  body: string;
  clientContext?: ChatClientContextInput;
};

export type PostWebMessageResult = {
  parentMessage: UnifiedMessageRow;
  aiMessage: UnifiedMessageRow | null;
};

const TRANSACTIONAL_TOOLS = new Set<string>([
  "log_daily_entry",
  "record_family_event",
  "create_activity_concept",
  "add_planner_item",
  "fill_planner_gaps",
  "reschedule_planner_item",
  "create_future_item",
  "update_future_item",
  "complete_future_item",
  "schedule_reminder",
  "snooze_reminder",
  "cancel_reminder",
]);

function classifyAiReply(reply: string, toolCalls: BearToolTrace[]): "conversation" | "command" {
  if (!toolCalls.length) return "conversation";
  const allTransactional = toolCalls.every((t) => TRANSACTIONAL_TOOLS.has(t.name));
  if (allTransactional && reply.length < 200) return "command";
  return "conversation";
}

function buildClientContextBlock(ctx?: ChatClientContextInput): string | null {
  if (!ctx) return null;
  const lines: string[] = ["# IMPLICIT UI CONTEXT (defaults; explicit user words override)"];
  if (ctx.view) lines.push(`- View: ${ctx.view}`);
  if (ctx.route) lines.push(`- Route: ${ctx.route}`);
  if (ctx.focusDate) lines.push(`- Focus date: ${ctx.focusDate}`);
  if (ctx.selectedItemId) lines.push(`- Selected item: ${ctx.selectedItemId}`);
  if (ctx.viewportTs) lines.push(`- Viewport time: ${ctx.viewportTs}`);
  return lines.length > 1 ? lines.join("\n") : null;
}

export async function postWebMessage(
  input: PostWebMessageInput,
): Promise<PostWebMessageResult> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const body = input.body.trim();
  if (!body) throw new Error("empty-body");
  if (body.length > 4000) throw new Error("too-long");

  const client = supabaseAdmin as any;

  // 1. Persist the parent's message.
  const { data: parentRow, error: parentErr } = await client
    .from("unified_messages")
    .insert({
      family_id: admin.familyId,
      user_id: admin.userId,
      sender_type: "parent",
      source: "web",
      body,
      message_class: "conversation",
      metadata: { author_display_name: admin.displayName ?? null },
    })
    .select(
      "id, family_id, user_id, sender_type, source, body, occurred_at, sms_message_id, ai_proposal_id, core_identity_id, in_reply_to_id, tool_calls, message_class, metadata",
    )
    .single();
  if (parentErr || !parentRow) throw new Error("post-failed");
  const parentMessage = rowToMessage(parentRow);

  // 1b. PUBLIC DEMO INTERCEPT — the sandbox never reaches the AI gateway.
  // The visitor still gets a real round trip (their message is persisted and
  // rendered); the reply is canned, so a public demo costs exactly zero AI
  // spend no matter how much traffic it sees.
  if (isDemoSandboxFamily(admin.familyId)) {
    const { data: cannedRow } = await client
      .from("unified_messages")
      .insert({
        family_id: admin.familyId,
        user_id: null,
        sender_type: "ai",
        source: "web",
        body: DEMO_CHAT_INTERCEPT,
        in_reply_to_id: parentMessage.id,
        message_class: "conversation",
        metadata: { channel: "web", kind: DEMO_CHAT_INTERCEPT_MARKER },
      })
      .select(
        "id, family_id, user_id, sender_type, source, body, occurred_at, sms_message_id, ai_proposal_id, core_identity_id, in_reply_to_id, tool_calls, message_class, metadata",
      )
      .single();
    return { parentMessage, aiMessage: cannedRow ? rowToMessage(cannedRow) : null };
  }


  // 2. Pull token-optimised history: last 15 conversation + last 3 command.
  const [{ data: convRows }, { data: cmdRows }] = await Promise.all([
    client
      .from("unified_messages")
      .select("body, sender_type, source, occurred_at, metadata, message_class")
      .eq("family_id", admin.familyId)
      .eq("message_class", "conversation")
      .order("occurred_at", { ascending: false })
      .limit(15),
    client
      .from("unified_messages")
      .select("body, sender_type, source, occurred_at, metadata, message_class")
      .eq("family_id", admin.familyId)
      .eq("message_class", "command")
      .order("occurred_at", { ascending: false })
      .limit(3),
  ]);
  // CRITICAL — Phase 4: filter SRE alert rows out of AI history so the
  // model never hallucinates from its own watchdog noise. Pre-Launch
  // Epic mandate. Class filter above already excludes them, but we also
  // strip any row tagged `metadata.kind === 'watchdog_alert'` defensively.
  const merged = [...((convRows ?? []) as any[]), ...((cmdRows ?? []) as any[])]
    .sort((a, b) => (a.occurred_at < b.occurred_at ? -1 : 1))
    .filter((r) => {
      const kind = (r?.metadata as { kind?: string } | null)?.kind;
      if (kind === "watchdog_alert" || kind === "sre_alert") return false;
      return r.body !== body || r.sender_type !== "parent";
    });

  const history: BearAgentMessage[] = merged.map((r) => ({
    role: r.sender_type as "parent" | "ai" | "system",
    body: r.body,
    occurredAt: r.occurred_at,
    source: r.source,
    authorName: (r.metadata?.author_display_name as string | null) ?? null,
  }));

  // 2.4 Inject implicit UI context as a synthetic system message.
  const ctxBlock = buildClientContextBlock(input.clientContext);
  if (ctxBlock) {
    history.push({
      role: "system",
      body: ctxBlock,
      occurredAt: new Date().toISOString(),
      source: "system",
      authorName: null,
    });
  }

  // 2.5 Inject doc-mention context as a synthetic system message.
  const mentionContext = await buildMentionContextBlock(admin.familyId, body);
  if (mentionContext) {
    history.push({
      role: "system",
      body: mentionContext,
      occurredAt: new Date().toISOString(),
      source: "system",
      authorName: null,
    });
  }

  // 3. Run the agent.
  const result = await runBearAgent({
    familyId: admin.familyId,
    channel: "web",
    history,
    latestUserMessage: body,
    userId: admin.userId,
    authorLabel: admin.displayName ?? null,
    fromE164: null,
  });

  // 4. Persist AI reply.
  const messageClass = classifyAiReply(result.reply, result.toolCalls);
  const { data: aiRow } = await client
    .from("unified_messages")
    .insert({
      family_id: admin.familyId,
      user_id: null,
      sender_type: "ai",
      source: "web",
      body: result.reply,
      ai_proposal_id: result.proposalId,
      core_identity_id: result.coreId,
      in_reply_to_id: parentMessage.id,
      tool_calls: result.toolCalls,
      message_class: messageClass,
      metadata: { channel: "web" },
    })
    .select(
      "id, family_id, user_id, sender_type, source, body, occurred_at, sms_message_id, ai_proposal_id, core_identity_id, in_reply_to_id, tool_calls, message_class, metadata",
    )
    .single();
  const aiMessage = aiRow ? rowToMessage(aiRow) : null;

  await recordFamilyEvent({
    familyId: admin.familyId,
    eventType: "chat_exchange",
    source: "web",
    severity: "info",
    relatedId: result.proposalId,
    createdBy: admin.userId,
    payload: {
      summary: `Web chat: "${body.slice(0, 80)}"`,
      toolCount: result.toolCalls.length,
    },
  });

  return { parentMessage, aiMessage };
}
