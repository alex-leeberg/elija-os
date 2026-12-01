/**
 * support.server.ts — server-only data access for the Service Inbox.
 *
 * The `support_*` tables carry no RLS grants for `anon`/`authenticated` on
 * purpose: the public contact form is an unauthenticated write path, so the
 * only safe boundary is server code that validates first and then uses
 * `supabaseAdmin`. Reads and replies additionally require a super-admin.
 *
 * Replies use the managed email sender; delivery and suppression have one authority.
 */

import {
  CONTACT_LIMITS,
  deriveSubject,
  evaluateContactSubmission,
  type ContactInput,
} from "@elija-os/core/support/contactGuard";
import {
  normaliseInboundMail,
  stripSubjectPrefixes,
} from "@elija-os/core/support/inboundMail";
import {
  statusAfterInboundMessage,
  statusAfterManualChange,
  statusAfterOutboundReply,
} from "@elija-os/core/support/threadStatus";

import { countUnreadThreads } from "@elija-os/core/support/unreadThreads";
import { threadGroupKey } from "@elija-os/core/support/threadGrouping";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendSupportEmail } from "./supportEmail.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

/**
 * Sending happens on the verified delegated subdomain; the address a visitor
 * should answer to is the forwarded root-domain mailbox, carried as Reply-To.
 */
function supportContactEmail() {
  return process.env["ELIJA_SUPPORT_REPLY_TO"] ?? "hi@elija.life";
}



export type SupportThread = {
  id: string;
  subject: string;
  fromEmail: string;
  fromName: string | null;
  locale: "de" | "en";
  status: "open" | "pending" | "closed";
  isSpam: boolean;
  lastMessageAt: string;
  createdAt: string;
};

export type SupportMessage = {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  authorEmail: string | null;
  recipientEmail?: string | null;
  hasAttachments?: boolean;
  createdAt: string;
};

function mapThread(row: any): SupportThread {
  return {
    id: row.id,
    subject: row.subject ?? "",
    fromEmail: row.from_email,
    fromName: row.from_name ?? null,
    locale: row.locale === "en" ? "en" : "de",
    status: row.status,
    isSpam: Boolean(row.is_spam),
    lastMessageAt: row.last_message_at,
    createdAt: row.created_at,
  };
}

/** Cheap, non-reversible bucket key for per-IP rate limiting. */
async function hashIp(ip: string | null): Promise<string | null> {
  if (!ip) return null;
  const bytes = new TextEncoder().encode(`elija-support:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest).slice(0, 16))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function submitContactMessage(
  input: ContactInput & { locale: "de" | "en" },
  clientIp: string | null,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const verdict = evaluateContactSubmission(input);
  // A bot verdict answers "ok" to the caller: telling a scraper why it failed
  // just teaches it the next bypass. Nothing is stored.
  if (!verdict.ok) return verdict.reason === "bot" ? { ok: true } : { ok: false, reason: verdict.reason };

  const ipHash = await hashIp(clientIp);
  if (ipHash) {
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await supabaseAdmin
      .from("support_threads")
      .select("id", { count: "exact", head: true })
      .eq("submitter_ip_hash", ipHash)
      .gte("created_at", since);
    if ((count ?? 0) >= CONTACT_LIMITS.maxPerIpPerHour) {
      return { ok: false, reason: "rate-limited" };
    }
  }

  const { data: thread, error } = await supabaseAdmin
    .from("support_threads")
    .insert({
      subject: deriveSubject(input.subject, input.message),
      from_email: input.email.trim().toLowerCase(),
      from_name: input.name.trim() || null,
      locale: input.locale,
      spam_score: verdict.spamScore,
      is_spam: verdict.isSpam,
      submitter_ip_hash: ipHash,
    })
    .select("id")
    .single();
  if (error || !thread) return { ok: false, reason: "storage" };

  await supabaseAdmin.from("support_messages").insert({
    thread_id: thread.id,
    direction: "inbound",
    body: input.message.trim(),
    author_email: input.email.trim().toLowerCase(),
  });

  // Spam never gets a confirmation — that would turn the form into a relay.
  if (!verdict.isSpam) {
    await sendContactReceipt(input.email.trim().toLowerCase(), input.locale, thread.id);
  }

  return { ok: true };
}

/**
 * A short "it arrived" mail. Without it the visitor stares at a form and has no
 * proof anything happened — the single biggest trust leak on a launch page.
 */
async function sendContactReceipt(to: string, locale: "de" | "en", submissionId: string) {
  await sendSupportEmail("contact-received", to, {
    templateData: { locale, contactEmail: supportContactEmail() },
    replyTo: supportContactEmail(),
    idempotencyKey: `contact-received-${submissionId}`,
  });
}

/**
 * Ingests a forwarded reply from the mail provider into the matching thread.
 * Matching is by sender address plus normalised subject; anything unmatched
 * opens a fresh thread so nothing is lost.
 */
export async function ingestInboundEmail(
  payload: unknown,
  extra: { recipient?: string | null; hasAttachments?: boolean } = {},
) {
  const mail = normaliseInboundMail(payload);
  if (!mail) return { ok: true as const, ingested: false };

  if (mail.externalId) {
    const { data: existing } = await supabaseAdmin
      .from("support_messages")
      .select("id")
      .eq("email_message_id", mail.externalId)
      .maybeSingle();
    if (existing) return { ok: true as const, ingested: false, duplicate: true };
  }

  const subject = stripSubjectPrefixes(mail.subject);
  const { data: match } = await supabaseAdmin
    .from("support_threads")
    .select("id, status")
    .eq("from_email", mail.fromEmail)
    .order("last_message_at", { ascending: false })
    .limit(5);

  let threadId: string | null = (match ?? [])[0]?.id ?? null;
  if (!threadId) {
    const { data: created, error } = await supabaseAdmin
      .from("support_threads")
      .insert({
        subject: subject || "(ohne Betreff)",
        from_email: mail.fromEmail,
        from_name: mail.fromName,
        locale: "de",
        spam_score: 0,
        is_spam: false,
      })
      .select("id")
      .single();
    if (error || !created) return { ok: false as const, ingested: false };
    threadId = created.id;
  }

  await supabaseAdmin.from("support_messages").insert({
    thread_id: threadId,
    direction: "inbound",
    body: mail.body,
    author_email: mail.fromEmail,
    email_message_id: mail.externalId,
    recipient_email: extra.recipient ?? null,
    has_attachments: extra.hasAttachments === true,
  } as never);

  await supabaseAdmin
    .from("support_threads")
    .update({
      status: statusAfterInboundMessage("pending"),
      last_message_at: new Date().toISOString(),
    })
    .eq("id", threadId);

  return { ok: true as const, ingested: true };
}


/** The service desk is a founder surface, not a per-tenant admin surface. */
async function requireFounder(accessToken: string) {
  const verified = await getVerifiedAdminFamily(accessToken);
  if (!verified.isFounder) throw new Error("forbidden");
  return verified;
}

export async function listSupportThreads(
  accessToken: string,
  scope: "inbox" | "closed" | "spam",
): Promise<{ threads: SupportThread[]; openCount: number }> {
  await requireFounder(accessToken);
  let query = supabaseAdmin
    .from("support_threads")
    .select("*")
    .is("deleted_at", null)
    .order("last_message_at", { ascending: false })
    .limit(100);

  if (scope === "spam") query = query.eq("is_spam", true);
  else if (scope === "closed") query = query.eq("is_spam", false).eq("status", "closed");
  else query = query.eq("is_spam", false).in("status", ["open", "pending"]);

  const { data } = await query;
  const { count } = await supabaseAdmin
    .from("support_threads")
    .select("id", { count: "exact", head: true })
    .is("deleted_at", null)
    .eq("is_spam", false)
    .eq("status", "open");

  return { threads: (data ?? []).map(mapThread), openCount: count ?? 0 };
}

export async function getSupportThread(accessToken: string, threadId: string) {
  await requireFounder(accessToken);
  const { data: thread } = await supabaseAdmin
    .from("support_threads")
    .select("*")
    .eq("id", threadId)
    .maybeSingle();
  if (!thread) throw new Error("thread-not-found");
  // Opening a thread marks it — and any open siblings in the same stack — read
  // for the unread badge so inspecting an alert stack clears its +1.
  const nowIso = new Date().toISOString();
  const targetKey = threadGroupKey({
    id: thread.id,
    subject: thread.subject ?? "",
    fromEmail: thread.from_email ?? "",
  });
  const { data: siblings } = await supabaseAdmin
    .from("support_threads")
    .select("id, subject, from_email")
    .is("deleted_at", null)
    .eq("is_spam", false)
    .in("status", ["open", "pending"])
    .limit(200);
  const siblingIds = new Set<string>([threadId]);
  for (const s of siblings ?? []) {
    if (
      threadGroupKey({
        id: s.id,
        subject: s.subject ?? "",
        fromEmail: s.from_email ?? "",
      }) === targetKey
    ) {
      siblingIds.add(s.id);
    }
  }
  await supabaseAdmin
    .from("support_threads")
    .update({ founder_seen_at: nowIso } as never)
    .in("id", Array.from(siblingIds));
  const { data: messages } = await supabaseAdmin
    .from("support_messages")
    .select("*")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: true });

  return {
    thread: mapThread(thread),
    messages: (messages ?? []).map(
      (row: any): SupportMessage => ({
        id: row.id,
        direction: row.direction,
        body: row.body,
        authorEmail: row.author_email ?? null,
        recipientEmail: row.recipient_email ?? null,
        hasAttachments: row.has_attachments === true,
        createdAt: row.created_at,
      }),
    ),
  };
}

/** Founder blue dot: live threads whose newest inbound mail is unseen. */
export async function countUnreadSupportThreads(accessToken: string): Promise<{ count: number }> {
  await requireFounder(accessToken);
  const { data: threads } = await supabaseAdmin
    .from("support_threads")
    .select("*")
    .is("deleted_at", null)
    .eq("is_spam", false)
    .in("status", ["open", "pending"])
    .order("last_message_at", { ascending: false })
    .limit(200);
  const rows = (threads ?? []) as any[];
  if (rows.length === 0) return { count: 0 };
  const { data: inbound } = await supabaseAdmin
    .from("support_messages")
    .select("thread_id, created_at")
    .eq("direction", "inbound")
    .in("thread_id", rows.map((r) => r.id))
    .order("created_at", { ascending: false })
    .limit(1000);
  const latest = new Map<string, string>();
  for (const m of inbound ?? []) if (!latest.has(m.thread_id)) latest.set(m.thread_id, m.created_at);
  return {
    count: countUnreadThreads(
      rows.map((r) => ({
        id: r.id,
        subject: r.subject ?? "",
        fromEmail: r.from_email ?? "",
        isSpam: r.is_spam === true,
        status: r.status,
        deleted: false,
        lastInboundAt: latest.get(r.id) ?? null,
        founderSeenAt: r.founder_seen_at ?? null,
      })),
    ),
  };
}

export async function setSupportThreadStatus(
  accessToken: string,
  threadId: string,
  status: "open" | "pending" | "closed",
  isSpam?: boolean,
) {
  await requireFounder(accessToken);
  const decided = statusAfterManualChange({
    current: status,
    requested: status,
    markSpam: isSpam === true,
    unmarkSpam: isSpam === false,
  });
  const patch: { status: typeof status; is_spam?: boolean } = { status: decided.status };
  if (typeof decided.isSpam === "boolean") patch.is_spam = decided.isSpam;
  await supabaseAdmin.from("support_threads").update(patch).eq("id", threadId);
  return { ok: true as const };
}

export async function setSupportThreadsStatusBulk(
  accessToken: string,
  threadIds: string[],
  status: "open" | "pending" | "closed",
  isSpam?: boolean,
) {
  await requireFounder(accessToken);
  if (threadIds.length === 0) return { ok: true as const, updated: 0 };
  const decided = statusAfterManualChange({
    current: status,
    requested: status,
    markSpam: isSpam === true,
    unmarkSpam: isSpam === false,
  });
  const patch: { status: typeof status; is_spam?: boolean; founder_seen_at?: string } = {
    status: decided.status,
  };
  if (typeof decided.isSpam === "boolean") patch.is_spam = decided.isSpam;
  if (decided.status === "closed") patch.founder_seen_at = new Date().toISOString();
  await supabaseAdmin.from("support_threads").update(patch as never).in("id", threadIds);
  return { ok: true as const, updated: threadIds.length };
}


export async function replyToSupportThread(
  accessToken: string,
  threadId: string,
  body: string,
  chosenLocale?: "de" | "en",
) {
  const verified = await requireFounder(accessToken);
  const trimmed = body.trim();
  if (!trimmed) throw new Error("empty-reply");
  if (trimmed.length > CONTACT_LIMITS.message) throw new Error("too-long");

  const { data: thread } = await supabaseAdmin
    .from("support_threads")
    .select("id, subject, from_email, locale")
    .eq("id", threadId)
    .maybeSingle();
  if (!thread) throw new Error("thread-not-found");

  const locale: "de" | "en" = chosenLocale ?? (thread.locale === "en" ? "en" : "de");
  const messageId = crypto.randomUUID();
  const subject = thread.subject
    ? /^re:/i.test(thread.subject) ? thread.subject : `Re: ${thread.subject}`
    : locale === "de"
      ? "Ihre Anfrage an Elija OS"
      : "Your request to Elija OS";

  const sent = await sendSupportEmail("support-reply", thread.from_email, {
    templateData: { body: trimmed, locale, subject, contactEmail: supportContactEmail() },
    replyTo: supportContactEmail(),
    idempotencyKey: `support-reply-${messageId}`,
  });

  await supabaseAdmin.from("support_messages").insert({
    thread_id: threadId,
    direction: "outbound",
    body: trimmed,
    author_email: verified.email,
    author_user_id: verified.userId,
    email_message_id: sent ? messageId : null,
  });

  await supabaseAdmin
    .from("support_threads")
    .update({
      status: statusAfterOutboundReply("open"),
      last_message_at: new Date().toISOString(),
    })
    .eq("id", threadId);


  return { ok: true as const, queued: sent };
}
