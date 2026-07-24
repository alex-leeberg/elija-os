/**
 * Phase 8 — SMS-side alert acknowledgement.
 *
 * The dashboard ack path (acknowledgeAlertFn) requires a JWT. SMS replies
 * have no JWT; instead we authorize by phone-link membership: the inbound
 * phone number must be a non-deleted parent_phone_links entry in the same
 * family as the alert. This mirrors the existing escalate-unack invariant
 * (only same-family humans can close the loop).
 *
 * The 6-character code is the first 6 chars of agent_goal_alerts.id (uuid),
 * which is what the live failover SMS includes in its body.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export async function acknowledgeAlertViaSms(input: {
  ackCode: string;
  fromPhoneCandidates: string[];
}): Promise<{ ok: boolean; alertId?: string; familyId?: string; reason?: string }> {
  const code = input.ackCode.trim().toLowerCase();
  if (!/^[0-9a-f]{6,12}$/i.test(code)) return { ok: false, reason: "bad-format" };
  const client = supabaseAdmin as any;

  // Find phone link(s) for the sender
  const { data: links } = await client
    .from("parent_phone_links")
    .select("family_id, user_id")
    .in("phone_e164", input.fromPhoneCandidates)
    .eq("is_deleted", false);
  const familyIds = Array.from(
    new Set(((links ?? []) as Array<{ family_id: string }>).map((r) => r.family_id)),
  );
  if (familyIds.length === 0) return { ok: false, reason: "unknown-sender" };

  // Find an open alert in those families whose id starts with the code
  const { data: alerts } = await client
    .from("agent_goal_alerts")
    .select("id, family_id")
    .in("family_id", familyIds)
    .is("closed_at", null)
    .ilike("id", `${code}%`)
    .limit(2);

  const matches = (alerts ?? []) as Array<{ id: string; family_id: string }>;
  if (matches.length === 0) return { ok: false, reason: "no-open-alert" };
  if (matches.length > 1) return { ok: false, reason: "ambiguous-code" };

  const alert = matches[0];
  const userId = ((links ?? []) as Array<{ family_id: string; user_id: string | null }>).find(
    (l) => l.family_id === alert.family_id,
  )?.user_id ?? null;

  const now = new Date().toISOString();
  await client
    .from("agent_goal_alerts")
    .update({
      acknowledged_at: now,
      acknowledged_by: userId,
      closed_at: now,
      metadata: { ack_via: "sms" },
    })
    .eq("id", alert.id);

  return { ok: true, alertId: alert.id, familyId: alert.family_id };
}
