/**
 * analytics/events — the entire vocabulary of the cookieless analytics stream.
 *
 * Everything here is pure so the two guarantees we promise on the privacy page
 * can be unit-tested instead of trusted:
 *
 *  1. only names from `ANALYTICS_EVENTS` are ever stored — a future caller
 *     cannot accidentally push free text (a child's name, a note) into the
 *     telemetry table;
 *  2. props are reduced to numbers, booleans and short enum-ish tokens, never
 *     arbitrary strings.
 */

export const ANALYTICS_EVENTS = [
  "pageview",
  "demo_session_started",
  "view_switched_kid",
  "view_switched_parent",
  "kid_activity_tapped",
  "kid_micro_steps_opened",
  "kid_micro_steps_completed",
  "kid_talker_opened",
  "kid_talk_area_opened",
  "kid_talk_phrase_spoken",
  "kid_pause_used",
  "kid_play_used",
  "kid_skip_used",
  "kid_delay_used",
  "kid_flow_opened",
  "bear_spoke",
  "founder_letter_opened",
  "founder_letter_paged",
  "science_hub_opened",
  "pricing_opened",
  "checkout_started",
  "signup_started",
  "signup_completed",
  "landing_demo_clicked",
  "landing_viewed",
  "landing_section_seen",
] as const;

export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];

const EVENT_SET = new Set<string>(ANALYTICS_EVENTS);

export function isAnalyticsEvent(value: unknown): value is AnalyticsEvent {
  return typeof value === "string" && EVENT_SET.has(value);
}

export const ANALYTICS_SURFACES = ["public", "demo", "app"] as const;
export type AnalyticsSurface = (typeof ANALYTICS_SURFACES)[number];

export function normalizeSurface(value: unknown): AnalyticsSurface {
  return value === "demo" || value === "app" ? value : "public";
}

export type DeviceClass = "mobile" | "tablet" | "desktop";

/** Coarse device bucket — three values, no fingerprinting. */
export function classifyDevice(userAgent: string | null | undefined): DeviceClass {
  const ua = (userAgent ?? "").toLowerCase();
  if (!ua) return "desktop";
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android|windows phone/.test(ua)) return "mobile";
  return "desktop";
}

/** Keep only the host of a referrer, and drop our own domains. */
export function referrerHost(
  referrer: string | null | undefined,
  selfHost?: string | null,
): string | null {
  if (!referrer) return null;
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
  if (!host) return null;
  const self = (selfHost ?? "").toLowerCase().replace(/^www\./, "");
  if (self && (host === self || host.endsWith(`.${self}`))) return null;
  return host.slice(0, 120);
}

/**
 * Path only: query strings and fragments can carry tokens or free text, so
 * they never reach the table. Ids in the path are collapsed to `:id` so the
 * "top pages" list stays readable.
 */
export function normalizePath(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw) return null;
  const withoutQuery = raw.split("#")[0]!.split("?")[0]!;
  if (!withoutQuery.startsWith("/")) return null;
  const collapsed = withoutQuery
    .split("/")
    .map((segment) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment) ||
      /^\d{4,}$/.test(segment)
        ? ":id"
        : segment,
    )
    .join("/");
  const trimmed = collapsed.length > 1 ? collapsed.replace(/\/+$/, "") : collapsed;
  return (trimmed || "/").slice(0, 200);
}

export type AnalyticsProps = Record<string, number | boolean | string>;

const MAX_PROPS = 6;
const MAX_TOKEN_LEN = 40;

/**
 * Props are for shape, not content: numbers, booleans, and short slug-ish
 * tokens (`toothbrushing`, `step_3`). Anything else is dropped silently —
 * a lost datapoint is always cheaper than leaked content.
 */
export function sanitizeProps(input: unknown): AnalyticsProps {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const out: AnalyticsProps = {};
  for (const [rawKey, value] of Object.entries(input as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_PROPS) break;
    const key = rawKey.trim().slice(0, 32);
    if (!/^[a-z][a-z0-9_]*$/i.test(key)) continue;
    if (typeof value === "number" && Number.isFinite(value)) {
      out[key] = Math.round(value * 1000) / 1000;
      continue;
    }
    if (typeof value === "boolean") {
      out[key] = value;
      continue;
    }
    if (typeof value === "string") {
      const token = value.trim();
      // Only enum-ish tokens: no spaces, no punctuation, bounded length.
      if (token && token.length <= MAX_TOKEN_LEN && /^[a-z0-9_:-]+$/i.test(token)) out[key] = token;
    }
  }
  return out;
}

export function normalizeLocale(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^[a-z]{2}(-[A-Za-z]{2})?$/.exec(value.trim());
  return match ? value.trim().slice(0, 5).toLowerCase() : null;
}

export function normalizeGeo(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 80) return null;
  // Edge headers occasionally send placeholders for unknown locations.
  if (/^(unknown|xx|t1)$/i.test(trimmed)) return null;
  return trimmed;
}
