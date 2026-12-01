/**
 * resendInbound — turns a Resend `email.received` webhook plus the fetched
 * full email into the flat shape `normaliseInboundMail` already understands.
 *
 * The webhook itself carries only metadata (id, from, to, subject); the body
 * is fetched separately. Keeping the mapping pure means the route stays a thin
 * verify → fetch → ingest pipeline.
 */

type Unknown = Record<string, unknown>;

export type ResendReceivedEvent = {
  emailId: string;
  from: string;
  to: string[];
  subject: string;
  messageId: string | null;
  hasAttachments: boolean;
};

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function list(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(str).filter(Boolean);
  const single = str(value);
  return single ? [single] : [];
}

/** Returns null for any event that is not a usable `email.received`. */
export function parseResendReceivedEvent(payload: unknown): ResendReceivedEvent | null {
  if (!payload || typeof payload !== "object") return null;
  const raw = payload as Unknown;
  if (raw["type"] !== "email.received") return null;
  const data = raw["data"];
  if (!data || typeof data !== "object") return null;
  const d = data as Unknown;
  const emailId = str(d["email_id"]) || str(d["id"]);
  if (!emailId) return null;
  const attachments = d["attachments"];
  return {
    emailId,
    from: str(d["from"]),
    to: list(d["to"]).map((a) => a.toLowerCase()),
    subject: str(d["subject"]),
    messageId: str(d["message_id"]) || null,
    hasAttachments: Array.isArray(attachments) && attachments.length > 0,
  };
}

/** Picks the first recipient on our own domain, else the first recipient. */
export function pickRecipient(to: readonly string[], domain = "elija.life"): string | null {
  const bare = to.map((entry) => {
    const m = /<([^<>]+)>/.exec(entry);
    return (m ? m[1]! : entry).trim().toLowerCase();
  });
  return bare.find((a) => a.endsWith(`@${domain}`)) ?? bare[0] ?? null;
}

/** Very small HTML → text fallback for mails without a text part. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(br|\/p|\/div|\/li|\/h\d)\s*\/?>/gi, "\n")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Merges the webhook event with the fetched email into the flat payload of
 * `normaliseInboundMail`. The message id prefers the RFC Message-ID so a
 * retried webhook stays idempotent; Resend's own id is the fallback.
 */
export function resendToInboundPayload(event: ResendReceivedEvent, fetched: unknown) {
  const f = (fetched && typeof fetched === "object" ? fetched : {}) as Unknown;
  const text = str(f["text"]) || htmlToText(str(f["html"]));
  const fetchedAttachments = f["attachments"];
  return {
    from: str(f["from"]) || event.from,
    subject: str(f["subject"]) || event.subject,
    text,
    message_id: str(f["message_id"]) || event.messageId || `resend:${event.emailId}`,
    recipient: pickRecipient(list(f["to"]).length ? list(f["to"]) : event.to),
    hasAttachments:
      event.hasAttachments || (Array.isArray(fetchedAttachments) && fetchedAttachments.length > 0),
  };
}
