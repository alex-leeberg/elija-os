/**
 * Kid-side analytics — live RPC (no offline outbox).
 *
 * Wave 2 (Sync Sunset finalize): replaces the deleted IDB-backed
 * outbox path. Three telemetry events the Kid View dispatches:
 *
 *   - activity_started      — first time a row becomes the active card
 *   - timer_rejected_drag   — kid tried to drop while min-duration locked
 *   - panic_override        — manual reset / wake from kid surface
 *
 * Auth model: runs under the family admin's Supabase session
 * (`requireSupabaseAuth` middleware). RLS on `event_logs` already
 * permits INSERT for `can_manage_family(family_id)`, so no
 * service-role bypass is needed.
 *
 * Failure mode: soft. The handler returns `{ ok: false, error }`
 * on any DB / RLS error and never throws. Callers fire-and-forget.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const KidEventSchema = z.object({
  eventType: z.enum(["activity_started", "timer_rejected_drag", "panic_override"]),
  occurredAt: z.string().datetime(),
  plannedDayItemId: z.string().uuid().optional(),
  activityConceptId: z.string().uuid().optional(),
  conceptKey: z.string().max(120).optional(),
  label: z.string().max(200).optional(),
  position: z.number().int().min(0).max(500).optional(),
  clientMutationId: z.string().uuid(),
  location: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
      accuracy: z.number().optional(),
    })
    .optional(),
});

export type KidPlannerEventInput = z.input<typeof KidEventSchema>;

export const recordKidPlannerEventFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => KidEventSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Resolve the admin's family_id via their role row.
    const { data: roleRow, error: roleError } = await supabase
      .from("user_roles")
      .select("family_id")
      .eq("user_id", userId)
      .eq("is_deleted", false)
      .limit(1)
      .maybeSingle();
    if (roleError || !roleRow?.family_id) {
      return { ok: false as const, error: "no-family-membership" };
    }
    const familyId = roleRow.family_id as string;


    const { error } = await supabase.from("event_logs").insert({
      family_id: familyId,
      device_id: null,
      planner_item_id: null,
      activity_concept_id: data.activityConceptId ?? null,
      event_type: data.eventType,
      occurred_at: data.occurredAt,
      location: data.location ?? null,
      created_by: userId,
      metadata: {
        client_mutation_id: data.clientMutationId,
        planned_day_item_id: data.plannedDayItemId ?? null,
        concept_key: data.conceptKey ?? null,
        label: data.label ?? null,
        position: data.position ?? null,
        source: "kid_view_live",
      },
    });
    if (error) {
      return { ok: false as const, error: error.message };
    }
    return { ok: true as const };
  });
