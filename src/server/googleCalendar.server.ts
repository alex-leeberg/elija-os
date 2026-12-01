/**
 * Phase 9.4 — Google Calendar (server-only) via Lovable connector gateway.
 *
 * In-memory TTL cache (5 min) keyed by familyId.
 *
 * PRIVACY: the gateway authenticates as the WORKSPACE OWNER (the founder), so
 * `calendars/primary` is the founder's own calendar. Until per-app-user OAuth
 * is wired (Phase 9.5), only founder-owned tenants may read it — every other
 * family gets an inert, empty calendar instead of the founder's appointments.
 */
import { familyMayUseSharedGoogle } from "./tenantOwner.server";

const GATEWAY_URL =
  "https://connector-gateway.lovable.dev/google_calendar/calendar/v3";

const TTL_MS = 5 * 60_000;

export type CalendarEvent = {
  id: string;
  title: string;
  start: string; // ISO datetime
  end: string; // ISO datetime
  allDay: boolean;
  location: string | null;
  description: string | null;
};

type CacheEntry = { events: CalendarEvent[]; expiresAt: number };
const cache = new Map<string, CacheEntry>();

export async function fetchUpcomingCalendarEvents(
  familyId: string,
  opts: { days?: number } = {},
): Promise<CalendarEvent[]> {
  const cached = cache.get(familyId);
  if (cached && cached.expiresAt > Date.now()) return cached.events;

  // Hard tenant gate — must run before any gateway call.
  if (!(await familyMayUseSharedGoogle(familyId))) {
    cache.set(familyId, { events: [], expiresAt: Date.now() + TTL_MS });
    return [];
  }

  const lovableKey = process.env.LOVABLE_API_KEY;
  const calKey = process.env.GOOGLE_CALENDAR_API_KEY;
  if (!lovableKey || !calKey) return [];

  const days = Math.min(30, Math.max(1, opts.days ?? 7));
  const timeMin = new Date().toISOString();
  const timeMax = new Date(Date.now() + days * 86_400_000).toISOString();
  const url = `${GATEWAY_URL}/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=50&timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}`;

  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": calKey,
      },
    });
    if (!res.ok) {
      console.error("[gcal] fetch failed", res.status, (await res.text()).slice(0, 300));
      return [];
    }
    const json = (await res.json()) as { items?: Array<Record<string, unknown>> };
    const events: CalendarEvent[] = (json.items ?? []).map((e) => {
      const start = (e.start as { dateTime?: string; date?: string } | undefined) ?? {};
      const end = (e.end as { dateTime?: string; date?: string } | undefined) ?? {};
      const allDay = !!start.date && !start.dateTime;
      return {
        id: String(e.id ?? ""),
        title: String(e.summary ?? "(untitled)"),
        start: String(start.dateTime ?? start.date ?? ""),
        end: String(end.dateTime ?? end.date ?? ""),
        allDay,
        location: (e.location as string | undefined) ?? null,
        description: (e.description as string | undefined) ?? null,
      };
    });
    cache.set(familyId, { events, expiresAt: Date.now() + TTL_MS });
    return events;
  } catch (err) {
    console.error("[gcal] fetch error", err);
    return [];
  }
}

/**
 * Compact array of free/busy slots over the next `days` days for the brain.
 * Each event becomes a single line.
 */
export function summarizeCalendarForPrompt(events: CalendarEvent[]): string {
  if (!events.length) return "(no upcoming calendar events)";
  return events
    .slice(0, 25)
    .map((e) => {
      const tag = e.allDay ? "all-day" : "";
      return `- ${e.start} → ${e.end} ${tag} :: ${e.title}${e.location ? ` @ ${e.location}` : ""}`.trim();
    })
    .join("\n");
}
