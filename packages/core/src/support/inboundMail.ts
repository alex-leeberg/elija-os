/**
 * inboundMail — normalise a forwarding provider's payload into our shape.
 *
 * `hi@elija.life` has no mailbox on our side; it is forwarded. The moment a
 * provider that can POST inbound mail is wired up (Cloudflare Email Routing,
 * ImprovMX, Postmark inbound), its payload lands here. Providers disagree on
 * every field name, so the shape-guessing lives in one pure function with
 * tests instead of inside the route handler.
 */

export type NormalisedInboundMail = {
  fromEmail: string;
  fromName: string | null;
  subject: string;
  body: string;
  /** Provider message id, used to make ingestion idempotent. */
  externalId: string | null;
};

type Unknown = Record<string, unknown>;

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function pick(source: Unknown, keys: readonly string[]): string {
  for (const key of keys) {
    const value = str(source[key]);
    if (value) return value;
  }
  return "";
}

/**
 * Splits `Alex Leeberg <alex@example.com>` into name + address. Bare addresses
 * and quoted display names both survive.
 */
export function parseAddress(raw: string): { email: string; name: string | null } {
  const trimmed = raw.trim();
  const angled = /^(.*)<([^<>]+)>\s*$/.exec(trimmed);
  if (angled) {
    const name = (angled[1] ?? "").trim().replace(/^"(.*)"$/, "$1").trim();
    return { email: (angled[2] ?? "").trim().toLowerCase(), name: name || null };
  }
  return { email: trimmed.toLowerCase(), name: null };
}

/** Strips a leading Re:/AW:/Fwd: chain so replies join the original thread. */
export function stripSubjectPrefixes(subject: string): string {
  let out = subject.trim();
  for (let i = 0; i < 6; i += 1) {
    const next = out.replace(/^\s*(re|aw|antw|fw|fwd|wg)\s*(\[\d+\])?\s*:\s*/i, "");
    if (next === out) break;
    out = next;
  }
  return out.trim();
}

/**
 * Removes the quoted history so the inbox shows what the person actually
 * wrote. Conservative on purpose: only well-known separators are cut.
 */
export function stripQuotedReply(body: string): string {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const cutIndex = lines.findIndex((line) =>
    /^\s*(>|-{2,}\s*(original message|urspr[üu]ngliche nachricht)|On .+ wrote:$|Am .+ schrieb .+:$)/i.test(
      line,
    ),
  );
  const kept = cutIndex >= 0 ? lines.slice(0, cutIndex) : lines;
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Returns null when the payload has no usable sender or body — the route then
 * answers 200 so a provider never retries an unparseable mail forever.
 */
export function normaliseInboundMail(payload: unknown): NormalisedInboundMail | null {
  if (!payload || typeof payload !== "object") return null;
  const raw = payload as Unknown;
  // Postmark-style nesting and Cloudflare-style flat payloads both appear.
  const source = (raw["message"] && typeof raw["message"] === "object"
    ? (raw["message"] as Unknown)
    : raw) as Unknown;

  const fromRaw = pick(source, ["from", "From", "sender", "from_email", "FromFull"]) ||
    (() => {
      const full = source["FromFull"];
      return full && typeof full === "object" ? str((full as Unknown)["Email"]) : "";
    })();
  if (!fromRaw) return null;

  const parsed = parseAddress(fromRaw);
  if (!parsed.email.includes("@")) return null;

  const nameField = pick(source, ["from_name", "fromName", "FromName", "sender_name"]);
  const subject = stripSubjectPrefixes(pick(source, ["subject", "Subject", "headers.subject"]));
  const bodyRaw = pick(source, ["text", "TextBody", "body", "body_plain", "plain", "content"]);
  const body = stripQuotedReply(bodyRaw);
  if (!body) return null;

  return {
    fromEmail: parsed.email,
    fromName: nameField || parsed.name,
    subject: subject || (body.slice(0, 60) + (body.length > 60 ? "…" : "")),
    externalId:
      pick(source, ["message_id", "MessageID", "messageId", "id", "Message-ID"]) || null,
  body,
  };
}
