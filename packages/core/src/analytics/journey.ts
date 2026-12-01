/**
 * analytics/journey — turning a flat event stream into the two things the
 * founder actually asks: "what did this one visitor do, in order?" and
 * "where do people fall out of the funnel?".
 *
 * Pure on purpose: sessionisation and funnel maths are exactly the kind of
 * off-by-one logic that must be tested, not eyeballed in a dashboard.
 */
import type { AnalyticsEvent } from "./events";

/** Props are sanitised at ingest, so only scalars can appear here. */
export type JsonScalar = string | number | boolean;

export type RawEventRow = {
  occurredAt: string;
  event: string;
  path: string | null;
  visitorHash: string;
  sessionRef: string | null;
  city: string | null;
  country: string | null;
  device: string | null;
  locale: string | null;
  referrerHost: string | null;
  utmSource: string | null;
  props?: Record<string, JsonScalar> | null;
};

export type JourneyStep = {
  occurredAt: string;
  event: string;
  path: string | null;
  props: Record<string, JsonScalar>;
};

export type Journey = {
  /** Stable, already-pseudonymous key: session thread or visitor of the day. */
  key: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  city: string | null;
  country: string | null;
  device: string | null;
  locale: string | null;
  referrerHost: string | null;
  utmSource: string | null;
  eventCount: number;
  steps: JourneyStep[];
};

/** A gap larger than this starts a new journey for the same visitor. */
export const SESSION_GAP_MS = 30 * 60 * 1000;

function threadKey(row: RawEventRow): string {
  return row.sessionRef ?? `v:${row.visitorHash}`;
}

/**
 * Groups events into journeys. Rows may arrive in any order; the result is
 * sorted newest journey first, steps oldest first.
 */
export function buildJourneys(rows: RawEventRow[], maxJourneys = 50): Journey[] {
  const sorted = [...rows].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const open = new Map<string, Journey>();
  const done: Journey[] = [];

  for (const row of sorted) {
    const key = threadKey(row);
    const ts = Date.parse(row.occurredAt);
    const current = open.get(key);
    const step: JourneyStep = {
      occurredAt: row.occurredAt,
      event: row.event,
      path: row.path,
      props: (row.props ?? {}) as Record<string, JsonScalar>,
    };

    if (current && ts - Date.parse(current.endedAt) <= SESSION_GAP_MS) {
      current.steps.push(step);
      current.endedAt = row.occurredAt;
      current.eventCount += 1;
      current.durationSeconds = Math.max(
        0,
        Math.round((Date.parse(current.endedAt) - Date.parse(current.startedAt)) / 1000),
      );
      // First non-null wins for context fields, so a later event without geo
      // does not erase the city we learned on landing.
      current.city ??= row.city;
      current.country ??= row.country;
      current.device ??= row.device;
      current.locale ??= row.locale;
      current.referrerHost ??= row.referrerHost;
      current.utmSource ??= row.utmSource;
      continue;
    }

    if (current) done.push(current);
    open.set(key, {
      key: `${key}@${row.occurredAt}`,
      startedAt: row.occurredAt,
      endedAt: row.occurredAt,
      durationSeconds: 0,
      city: row.city,
      country: row.country,
      device: row.device,
      locale: row.locale,
      referrerHost: row.referrerHost,
      utmSource: row.utmSource,
      eventCount: 1,
      steps: [step],
    });
  }

  const all = [...done, ...open.values()];
  all.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return all.slice(0, maxJourneys);
}

export type FunnelStage = { event: AnalyticsEvent; visitors: number };

/** The demo funnel, in the order a visitor walks it. */
export const FUNNEL_EVENTS: AnalyticsEvent[] = [
  "pageview",
  "demo_session_started",
  "view_switched_kid",
  "kid_micro_steps_opened",
  "founder_letter_opened",
  "pricing_opened",
  "checkout_started",
];

/** Distinct visitors per stage — a visitor counts once per stage, not per hit. */
export function buildFunnel(rows: RawEventRow[], stages = FUNNEL_EVENTS): FunnelStage[] {
  return stages.map((event) => {
    const visitors = new Set<string>();
    for (const row of rows) if (row.event === event) visitors.add(row.visitorHash);
    return { event, visitors: visitors.size };
  });
}

/** Hour-of-day histogram in a given IANA zone (Berlin for us). */
export function hourHistogram(rows: RawEventRow[], timeZone = "Europe/Berlin"): number[] {
  const buckets = new Array<number>(24).fill(0);
  const fmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone });
  for (const row of rows) {
    const hour = Number.parseInt(fmt.format(new Date(row.occurredAt)), 10);
    if (Number.isFinite(hour) && hour >= 0 && hour < 24) buckets[hour] = (buckets[hour] ?? 0) + 1;
  }
  return buckets;
}

export type Counted = { label: string; count: number; visitors: number };

/** Generic "top N" tally with distinct-visitor counts. */
export function topBy(
  rows: RawEventRow[],
  pick: (row: RawEventRow) => string | null,
  limit = 15,
): Counted[] {
  const map = new Map<string, { count: number; visitors: Set<string> }>();
  for (const row of rows) {
    const label = pick(row);
    if (!label) continue;
    const entry = map.get(label) ?? { count: 0, visitors: new Set<string>() };
    entry.count += 1;
    entry.visitors.add(row.visitorHash);
    map.set(label, entry);
  }
  return [...map.entries()]
    .map(([label, v]) => ({ label, count: v.count, visitors: v.visitors.size }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}
