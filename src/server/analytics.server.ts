/**
 * analytics.server — the cookieless analytics backend.
 *
 * Two halves:
 *
 *  1. `recordAnalyticsEvent` — ingest. The visitor identity is derived HERE,
 *     from the request itself (IP + user agent + a daily rotating salt), so
 *     nothing is stored on the visitor's device and no banner is required.
 *     The raw IP never reaches the database.
 *  2. `getAnalyticsOverview` / `getAnalyticsJourney` — founder-only reads,
 *     aggregated in JS from a bounded window of rows.
 *
 * Everything here runs with the service role because the tables are closed to
 * anon and authenticated by design; the founder gate is enforced in code.
 */
import { createHash, randomBytes } from "node:crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "@/server/plannerSync.server";
import {
  classifyDevice,
  isAnalyticsEvent,
  normalizeGeo,
  normalizeLocale,
  normalizePath,
  normalizeSurface,
  referrerHost,
  sanitizeProps,
} from "@elija-os/core/analytics/events";
import {
  buildFunnel,
  buildJourneys,
  hourHistogram,
  topBy,
  type Journey,
  type JsonScalar,
  type RawEventRow,
} from "@elija-os/core/analytics/journey";

const MAX_WINDOW_ROWS = 20_000;

/* ------------------------------------------------------------------ ingest */

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Fetch (or create) the salt for today. Rotating daily is what makes the
 * visitor hash un-reversible tomorrow: the input that produced it is gone.
 */
async function dailySalt(): Promise<string> {
  const day = today();
  const { data } = await (supabaseAdmin as any)
    .from("analytics_daily_salt")
    .select("salt")
    .eq("day", day)
    .maybeSingle();
  if (data?.salt) return data.salt as string;

  const salt = randomBytes(24).toString("hex");
  // Concurrent first-hits are fine: the insert conflicts, we re-read.
  const { error } = await (supabaseAdmin as any)
    .from("analytics_daily_salt")
    .insert({ day, salt });
  if (error) {
    const { data: again } = await (supabaseAdmin as any)
      .from("analytics_daily_salt")
      .select("salt")
      .eq("day", day)
      .maybeSingle();
    return (again?.salt as string) ?? salt;
  }
  return salt;
}

function clientIp(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "0.0.0.0"
  );
}

function shortHash(...parts: string[]): string {
  return createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 24);
}

export type CollectInput = {
  event: string;
  path?: string | null;
  surface?: string | null;
  locale?: string | null;
  referrer?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmContent?: string | null;
  /** Demo session user id — hashed server-side into the journey thread. */
  sessionId?: string | null;
  props?: unknown;
};

export type CollectResult = { ok: boolean; reason?: string };

/** Never throws: analytics must not be able to break a page. */
export async function recordAnalyticsEvent(
  request: Request,
  input: CollectInput,
): Promise<CollectResult> {
  try {
    if (!isAnalyticsEvent(input.event)) return { ok: false, reason: "unknown-event" };

    const headers = request.headers;
    const salt = await dailySalt();
    const ip = clientIp(headers);
    const userAgent = headers.get("user-agent") ?? "";
    const visitorHash = shortHash(salt, ip, userAgent);
    const sessionRef = input.sessionId ? shortHash(salt, "session", input.sessionId) : null;
    const selfHost = (() => {
      try {
        return new URL(request.url).hostname;
      } catch {
        return null;
      }
    })();

    const clean = (value: unknown, max = 80): string | null => {
      if (typeof value !== "string") return null;
      const token = value.trim().slice(0, max);
      return token && /^[\w.\-/:+]+$/.test(token) ? token : null;
    };

    const { error } = await (supabaseAdmin as any).from("analytics_events").insert({
      visitor_hash: visitorHash,
      session_ref: sessionRef,
      surface: normalizeSurface(input.surface),
      event: input.event,
      path: normalizePath(input.path),
      referrer_host: referrerHost(input.referrer, selfHost),
      utm_source: clean(input.utmSource),
      utm_medium: clean(input.utmMedium),
      utm_content: clean(input.utmContent),
      city: normalizeGeo(headers.get("cf-ipcity")),
      region: normalizeGeo(headers.get("cf-region")),
      country: normalizeGeo(headers.get("cf-ipcountry")),
      device: classifyDevice(userAgent),
      locale: normalizeLocale(input.locale),
      props: sanitizeProps(input.props),
    });
    if (error) return { ok: false, reason: error.message };
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : "unknown" };
  }
}

/* -------------------------------------------------------------- founder read */

async function requireFounder(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!(admin as { isFounder?: boolean }).isFounder) throw new Error("founder-required");
  return admin;
}

export type AnalyticsRange = "24h" | "7d" | "30d";

function since(range: AnalyticsRange): string {
  const hours = range === "24h" ? 24 : range === "7d" ? 24 * 7 : 24 * 30;
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

async function loadRows(range: AnalyticsRange): Promise<RawEventRow[]> {
  const { data } = await (supabaseAdmin as any)
    .from("analytics_events")
    .select(
      "occurred_at, event, path, visitor_hash, session_ref, city, region, country, device, locale, referrer_host, utm_source, props",
    )
    .gte("occurred_at", since(range))
    .order("occurred_at", { ascending: false })
    .limit(MAX_WINDOW_ROWS);

  return ((data ?? []) as any[]).map((row) => ({
    occurredAt: row.occurred_at as string,
    event: row.event as string,
    path: (row.path ?? null) as string | null,
    visitorHash: row.visitor_hash as string,
    sessionRef: (row.session_ref ?? null) as string | null,
    city: (row.city ?? null) as string | null,
    country: (row.country ?? null) as string | null,
    device: (row.device ?? null) as string | null,
    locale: (row.locale ?? null) as string | null,
    referrerHost: (row.referrer_host ?? null) as string | null,
    utmSource: (row.utm_source ?? null) as string | null,
    props: (row.props ?? null) as Record<string, JsonScalar> | null,
  }));
}

export type AnalyticsOverview = {
  range: AnalyticsRange;
  visitors: number;
  pageviews: number;
  events: number;
  demoSessions: number;
  funnel: Array<{ event: string; visitors: number }>;
  pages: Array<{ label: string; count: number; visitors: number }>;
  cities: Array<{ label: string; count: number; visitors: number }>;
  countries: Array<{ label: string; count: number; visitors: number }>;
  referrers: Array<{ label: string; count: number; visitors: number }>;
  campaigns: Array<{ label: string; count: number; visitors: number }>;
  devices: Array<{ label: string; count: number; visitors: number }>;
  eventCounts: Array<{ label: string; count: number; visitors: number }>;
  hours: number[];
  days: Array<{ day: string; pageviews: number; visitors: number }>;
  journeys: Journey[];
  truncated: boolean;
};

export async function getAnalyticsOverview(
  accessToken: string,
  range: AnalyticsRange,
): Promise<AnalyticsOverview> {
  await requireFounder(accessToken);
  const rows = await loadRows(range);

  const pageviews = rows.filter((r) => r.event === "pageview");
  const visitors = new Set(rows.map((r) => r.visitorHash)).size;

  const dayMap = new Map<string, { pageviews: number; visitors: Set<string> }>();
  const berlinDay = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  for (const row of pageviews) {
    const day = berlinDay.format(new Date(row.occurredAt));
    const entry = dayMap.get(day) ?? { pageviews: 0, visitors: new Set<string>() };
    entry.pageviews += 1;
    entry.visitors.add(row.visitorHash);
    dayMap.set(day, entry);
  }

  return {
    range,
    visitors,
    pageviews: pageviews.length,
    events: rows.length,
    demoSessions: new Set(
      rows.filter((r) => r.event === "demo_session_started").map((r) => r.visitorHash),
    ).size,
    funnel: buildFunnel(rows),
    pages: topBy(pageviews, (r) => r.path),
    cities: topBy(rows, (r) => r.city),
    countries: topBy(rows, (r) => r.country),
    referrers: topBy(rows, (r) => r.referrerHost),
    campaigns: topBy(rows, (r) => r.utmSource),
    devices: topBy(rows, (r) => r.device, 3),
    eventCounts: topBy(
      rows.filter((r) => r.event !== "pageview"),
      (r) => r.event,
      20,
    ),
    hours: hourHistogram(rows),
    days: [...dayMap.entries()]
      .map(([day, v]) => ({ day, pageviews: v.pageviews, visitors: v.visitors.size }))
      .sort((a, b) => a.day.localeCompare(b.day)),
    journeys: buildJourneys(rows, 40),
    truncated: rows.length >= MAX_WINDOW_ROWS,
  };
}

/**
 * Retention. Delegates to the SQL function so the 90-day rule lives with the
 * data, and the cron route stays a thin trigger.
 */
export async function pruneAnalytics(
  maxAgeDays = 90,
): Promise<{ eventsDeleted: number; saltsDeleted: number }> {
  const { data, error } = await (supabaseAdmin as any).rpc("analytics_prune", {
    _max_age_days: maxAgeDays,
  });
  if (error) throw new Error(error.message);
  const payload = (data ?? {}) as { events_deleted?: number; salts_deleted?: number };
  return {
    eventsDeleted: Number(payload.events_deleted ?? 0),
    saltsDeleted: Number(payload.salts_deleted ?? 0),
  };
}
