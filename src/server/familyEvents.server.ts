/**
 * Phase 6.2 — Family Events producer helpers (server-only).
 *
 * Thin, fire-and-forget writer for the append-only `family_events` stream
 * that powers the History timeline (Phase 6.1). Callers should NEVER let an
 * event-write failure fail the user-facing mutation — these are best-effort
 * audit + UX signals, not source-of-truth state.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type FamilyEventSeverity = "info" | "notable" | "alert";

export type FamilyEventInput = {
  familyId: string;
  eventType: string;
  source: string; // e.g. "admin", "kid", "system", "ai"
  severity?: FamilyEventSeverity;
  payload?: Record<string, unknown>;
  relatedId?: string | null;
  occurredAt?: string;
  createdBy?: string | null;
};

export async function recordFamilyEvent(input: FamilyEventInput): Promise<void> {
  try {
    const client = supabaseAdmin as any;
    await client.from("family_events").insert({
      family_id: input.familyId,
      event_type: input.eventType,
      source: input.source,
      severity: input.severity ?? "info",
      payload: input.payload ?? {},
      related_id: input.relatedId ?? null,
      occurred_at: input.occurredAt ?? new Date().toISOString(),
      created_by: input.createdBy ?? null,
    });
  } catch (err) {
    // Best-effort. Log but never throw — the parent mutation must still succeed.
    console.error("[family-events] insert failed", err);
  }
}

/**
 * Phase 5 — Batched insert for the bulk-edit flow.
 *
 * Writes every event in a single INSERT round-trip. Callers should set a
 * shared `bulk_origin_id` in each event's payload so the RAG worker can
 * collapse the batch into one ingestion job (no N+1 flooding).
 *
 * Best-effort: a failure is logged but never thrown.
 */
export async function recordFamilyEventsBatch(
  inputs: readonly FamilyEventInput[],
): Promise<void> {
  if (inputs.length === 0) return;
  try {
    const client = supabaseAdmin as any;
    const rows = inputs.map((input) => ({
      family_id: input.familyId,
      event_type: input.eventType,
      source: input.source,
      severity: input.severity ?? "info",
      payload: input.payload ?? {},
      related_id: input.relatedId ?? null,
      occurred_at: input.occurredAt ?? new Date().toISOString(),
      created_by: input.createdBy ?? null,
    }));
    await client.from("family_events").insert(rows);
  } catch (err) {
    console.error("[family-events] batch insert failed", err);
  }
}
