/**
 * Build a chat-mention token referencing a medical document.
 * Format: #[Title](doc:<uuid>)
 * Renderer regex must stay in sync with `DOC_MENTION_RE`.
 */
export function buildDocMention(documentId: string, title: string): string {
  const safe = title.replace(/[\[\]\(\)\n]/g, " ").trim().slice(0, 80) || "Dokument";
  return `#[${safe}](doc:${documentId})`;
}

export const DOC_MENTION_RE = /#\[([^\]]+)\]\(doc:([0-9a-f-]{36})\)/g;

export type ParsedSegment =
  | { type: "text"; text: string }
  | { type: "doc"; documentId: string; title: string };

export function parseMentionSegments(body: string): ParsedSegment[] {
  const out: ParsedSegment[] = [];
  let last = 0;
  const re = new RegExp(DOC_MENTION_RE.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    if (m.index > last) out.push({ type: "text", text: body.slice(last, m.index) });
    out.push({ type: "doc", title: m[1], documentId: m[2] });
    last = m.index + m[0].length;
  }
  if (last < body.length) out.push({ type: "text", text: body.slice(last) });
  return out;
}

export const PENDING_MENTION_KEY = "bear:pending-mention";
