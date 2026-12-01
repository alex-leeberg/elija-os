/**
 * contactGuard — pure validation and spam scoring for the public contact form.
 *
 * A public, unauthenticated write endpoint on a launch page attracts bots
 * within hours. We deliberately avoid a CAPTCHA (a parent typing one-handed
 * while calming a child should not have to solve puzzles) and rely on signals
 * a bot trips over instead: a honeypot field, a plausible fill duration, and
 * link/shouting heuristics. Suspicious mail is kept, never silently dropped —
 * it lands in the inbox flagged as spam so a false positive stays recoverable.
 */

export const CONTACT_LIMITS = {
  name: 80,
  email: 200,
  subject: 140,
  message: 4000,
  /** Faster than this and no human typed it. */
  minElapsedMs: 2500,
  /** Threads per IP per hour before we stop accepting. */
  maxPerIpPerHour: 5,
} as const;

export type ContactInput = {
  name: string;
  email: string;
  subject: string;
  message: string;
  /** Honeypot: rendered off-screen, must stay empty. */
  honeypot?: string;
  /** Milliseconds between form mount and submit. */
  elapsedMs?: number;
};

export type ContactVerdict =
  | { ok: false; reason: "invalid-email" | "empty-message" | "too-long" | "bot" }
  | { ok: true; spamScore: number; isSpam: boolean };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

function countLinks(text: string): number {
  return (text.match(/https?:\/\/|www\./gi) ?? []).length;
}

function shoutRatio(text: string): number {
  const letters = text.replace(/[^A-Za-zÄÖÜäöüß]/g, "");
  if (letters.length < 20) return 0;
  const upper = letters.replace(/[^A-ZÄÖÜ]/g, "").length;
  return upper / letters.length;
}

/** 0 = clean, >= 3 = flagged as spam (still stored, just quarantined). */
export function scoreContactSpam(input: ContactInput): number {
  const text = `${input.subject}\n${input.message}`;
  let score = 0;
  const links = countLinks(text);
  if (links >= 1) score += 1;
  if (links >= 3) score += 2;
  if (shoutRatio(text) > 0.6) score += 1;
  if (/\b(seo|backlink|crypto|casino|viagra|loan offer)\b/i.test(text)) score += 3;
  if (/<\s*a\s|\[url=/i.test(text)) score += 2;
  if (input.message.trim().length < 15) score += 1;
  return score;
}

export function evaluateContactSubmission(input: ContactInput): ContactVerdict {
  if (input.honeypot && input.honeypot.trim() !== "") return { ok: false, reason: "bot" };
  if (typeof input.elapsedMs === "number" && input.elapsedMs < CONTACT_LIMITS.minElapsedMs) {
    return { ok: false, reason: "bot" };
  }
  const email = input.email.trim();
  if (!EMAIL_RE.test(email) || email.length > CONTACT_LIMITS.email) {
    return { ok: false, reason: "invalid-email" };
  }
  if (input.message.trim().length === 0) return { ok: false, reason: "empty-message" };
  if (
    input.name.length > CONTACT_LIMITS.name ||
    input.subject.length > CONTACT_LIMITS.subject ||
    input.message.length > CONTACT_LIMITS.message
  ) {
    return { ok: false, reason: "too-long" };
  }
  const spamScore = scoreContactSpam(input);
  return { ok: true, spamScore, isSpam: spamScore >= 3 };
}

/** Inbox subject fallback: first line of the message, trimmed to a headline. */
export function deriveSubject(subject: string, message: string, maxChars = 80): string {
  const explicit = subject.trim();
  if (explicit) return explicit.slice(0, maxChars);
  const firstLine = message.trim().split(/\n/)[0] ?? "";
  const flat = firstLine.replace(/\s+/g, " ").trim();
  if (!flat) return "(ohne Betreff)";
  return flat.length <= maxChars ? flat : `${flat.slice(0, maxChars - 1).trimEnd()}…`;
}
