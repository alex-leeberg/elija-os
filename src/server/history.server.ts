/**
 * Phase 6.1 — History server helpers.
 *
 * Reads the append-only `family_events` stream and returns chunks suitable
 * for the History timeline. Designed for cursor-based pagination so the
 * feed can be infinite-scrolled without OFFSET cost.
 */

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

export type FamilyEventSeverity = "info" | "notable" | "alert";

export type FamilyEventPayload = Record<string, unknown>;

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type FamilyEventRow = {
  id: string;
  occurredAt: string;
  eventType: string;
  source: string;
  severity: FamilyEventSeverity;
  payload: { [key: string]: JsonValue };
  relatedId: string | null;
};

export type ListFamilyEventsInput = {
  accessToken: string;
  /** ISO timestamp; return events strictly older than this. */
  beforeOccurredAt?: string | null;
  limit?: number;
};

export type ListFamilyEventsResult = {
  events: FamilyEventRow[];
  nextCursor: string | null;
};

const DEFAULT_PAGE = 50;
const MAX_PAGE = 200;

export async function listFamilyEvents(
  input: ListFamilyEventsInput,
): Promise<ListFamilyEventsResult> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const limit = Math.min(MAX_PAGE, Math.max(1, input.limit ?? DEFAULT_PAGE));

  let query = supabaseAdmin
    .from("family_events")
    .select("id, occurred_at, event_type, source, severity, payload, related_id")
    .eq("family_id", admin.familyId)
    .order("occurred_at", { ascending: false })
    .limit(limit + 1);

  if (input.beforeOccurredAt) {
    query = query.lt("occurred_at", input.beforeOccurredAt);
  }

  const { data, error } = await query;
  if (error) throw new Error("history-list-failed");

  const rows = (data ?? []) as Array<{
    id: string;
    occurred_at: string;
    event_type: string;
    source: string;
    severity: string;
    payload: Record<string, unknown> | null;
    related_id: string | null;
  }>;

  const hasMore = rows.length > limit;
  const trimmed = hasMore ? rows.slice(0, limit) : rows;

  const events: FamilyEventRow[] = trimmed.map((row) => ({
    id: row.id,
    occurredAt: row.occurred_at,
    eventType: row.event_type,
    source: row.source,
    severity:
      row.severity === "alert" || row.severity === "notable" ? row.severity : "info",
    payload: (row.payload ?? {}) as { [key: string]: JsonValue },
    relatedId: row.related_id,
  }));

  return {
    events,
    nextCursor: hasMore ? events[events.length - 1].occurredAt : null,
  };
}
