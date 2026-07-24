/**
 * Pure helpers for Pillar 4 — Outbound SMS engine.
 *
 * Lives separately from cron route files so we can Vitest the resolution
 * + keyword-detection logic without spinning up DB or LLM mocks.
 */

export type PhoneLink = {
  user_id: string | null;
  phone_e164: string;
  twilio_number: string | null;
};

export type RecipientResolution = {
  phones: PhoneLink[];
  /** True when we fell back to "all parents" because the requested
   *  recipient_user_ids didn't resolve to any phone. */
  usedFallback: boolean;
  /** Human-readable reason for logs. */
  reason: "explicit_match" | "fallback_all" | "no_phones" | "no_recipients_use_all";
};

/**
 * Resolve which `parent_phone_links` to SMS for a reminder.
 *
 * Rules:
 *  - recipient_user_ids empty AND fallbackOnNoMatch=true → use ALL phones
 *    (the historical "no recipients = broadcast" behaviour, kept for
 *    backwards compat with channel='sms' future items).
 *  - recipient_user_ids non-empty:
 *      - return matching phones if any.
 *      - if none match AND fallbackOnNoMatch=true (default for reminders),
 *        return ALL phones with usedFallback=true. This kills the silent
 *        "Remind me" bug where a recipient_user_id had no phone link.
 *  - No phones at all → empty + reason=no_phones.
 */
export function resolveReminderPhones(input: {
  recipientUserIds: string[];
  phones: PhoneLink[];
  fallbackOnNoMatch?: boolean;
}): RecipientResolution {
  const fallback = input.fallbackOnNoMatch !== false;
  if (input.phones.length === 0) {
    return { phones: [], usedFallback: false, reason: "no_phones" };
  }
  if (input.recipientUserIds.length === 0) {
    return { phones: input.phones, usedFallback: false, reason: "no_recipients_use_all" };
  }
  const matches = input.phones.filter((p) => p.user_id && input.recipientUserIds.includes(p.user_id));
  if (matches.length > 0) {
    return { phones: matches, usedFallback: false, reason: "explicit_match" };
  }
  if (fallback) {
    return { phones: input.phones, usedFallback: true, reason: "fallback_all" };
  }
  return { phones: [], usedFallback: false, reason: "no_phones" };
}

/* ------------------------------------------------------------------ */
/* Bear `schedule_reminder` channel inference from natural language    */
/* ------------------------------------------------------------------ */

const SMS_KEYWORDS = [
  // English
  /\bsms\b/i,
  /\btext( me| them| us| him| her)?\b/i,
  /\bmessage( me| them| us| him| her)?\b/i,
  // German
  /\bschreib( mir| uns| ihm| ihr)?\b/i,
  /\bnachricht\b/i,
];

const WEB_ONLY_KEYWORDS = [
  /\b(push|notification|notify in the app|in der app)\b/i,
];

export type Channel = "sms" | "web" | "both";

/**
 * Infer a default channel from the parent's free-text prompt, only when the
 * model didn't supply an explicit channel choice.
 *
 *   - "remind me by sms to ..." → "sms"
 *   - "text Anna in 30 min ..."  → "both" (SMS + chat for visibility)
 *   - "ping me in the app ..."   → "web"
 *   - otherwise                  → fallback (default "both")
 */
export function inferChannelFromPrompt(input: {
  prompt: string | null | undefined;
  modelChannel: string | null | undefined;
  fallback?: Channel;
}): Channel {
  const fallback = input.fallback ?? "both";
  const modelChannel = (input.modelChannel ?? "").trim().toLowerCase();
  // If the model gave us a concrete channel other than the default "web", trust it.
  if (modelChannel === "sms" || modelChannel === "both") return modelChannel;
  const prompt = (input.prompt ?? "").trim();
  if (!prompt) {
    return modelChannel === "web" ? "web" : fallback;
  }
  const isSms = SMS_KEYWORDS.some((re) => re.test(prompt));
  const isWeb = WEB_ONLY_KEYWORDS.some((re) => re.test(prompt));
  if (isSms && !isWeb) {
    // Strong "by SMS" intent → "sms"; "text Anna" intent → "both".
    return /\bby sms\b|\bper sms\b|\bonly sms\b|\bnur sms\b/i.test(prompt) ? "sms" : "both";
  }
  if (isWeb) return "web";
  if (modelChannel === "web") return "web";
  return fallback;
}
