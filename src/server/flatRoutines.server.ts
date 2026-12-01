import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { elijaDayKey } from "@/lib/time/berlinNow";
/** Canonical upgrade of open live/future containers; closed history is untouched. */
export async function ensureFlatDayRoutines(familyId: string, dayId: string, planDate: string) {
  if (planDate < elijaDayKey()) return;
  const { data: changed, error } = await supabaseAdmin.rpc("flatten_day_routines", { p_family_id: familyId, p_day_id: dayId });
  if (error) throw new Error(`routine-flatten-failed:${error.message}`);
  if (!changed) return;
  // The SQL function accepts a null system actor; generated types omit null.
  const db = supabaseAdmin as unknown as { rpc: (name: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };
  const { error: orderError } = await db.rpc("day_flow_normalize_order", {
    p_family_id: familyId, p_planned_day_id: dayId, p_actor_user_id: null,
    p_idempotency_key: crypto.randomUUID(), p_event_type: "reordered", p_payload: { source: "flat_routines" },
  });
  if (orderError) throw new Error(`routine-order-failed:${orderError.message}`);
}