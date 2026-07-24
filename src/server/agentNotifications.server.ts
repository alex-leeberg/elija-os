/**
 * Phase 9.3 — Agent notifications server helpers.
 *
 * - listForFamily: recent notifications (admin UI inbox).
 * - acknowledge: mark a single notification as acknowledged.
 * - acknowledgeRecentForCaregiver: called by the SMS inbound webhook so
 *   replying via SMS counts as acking the latest queued/sent nudges.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

export type AgentNotification = {
  id: string;
  familyId: string;
  caregiverProfileId: string | null;
  channel: "web" | "sms";
  urgency: "low" | "medium" | "high" | "critical";
  title: string;
  body: string;
  deeplink: string | null;
  status: string;
  thoughtId: string | null;
  acknowledgedAt: string | null;
  createdAt: string;
};

const COLS =
  "id, family_id, caregiver_profile_id, channel, urgency, title, body, deeplink, status, thought_id, acknowledged_at, created_at";

function rowToNotif(r: any): AgentNotification {
  return {
    id: r.id,
    familyId: r.family_id,
    caregiverProfileId: r.caregiver_profile_id ?? null,
    channel: r.channel,
    urgency: r.urgency,
    title: r.title,
    body: r.body,
    deeplink: r.deeplink ?? null,
    status: r.status,
    thoughtId: r.thought_id ?? null,
    acknowledgedAt: r.acknowledged_at ?? null,
    createdAt: r.created_at,
  };
}

export async function listAgentNotifications(
  accessToken: string,
  opts: { limit?: number; onlyUnack?: boolean } = {},
): Promise<AgentNotification[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  let q = client
    .from("agent_notifications")
    .select(COLS)
    .eq("family_id", admin.familyId)
    .order("created_at", { ascending: false })
    .limit(Math.min(200, Math.max(1, opts.limit ?? 50)));
  if (opts.onlyUnack) q = q.is("acknowledged_at", null);
  const { data } = await q;
  return ((data ?? []) as any[]).map(rowToNotif);
}

export async function acknowledgeAgentNotification(
  accessToken: string,
  notificationId: string,
): Promise<{ ok: true }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { error } = await (supabaseAdmin as any)
    .from("agent_notifications")
    .update({ status: "acknowledged", acknowledged_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("ack-failed");
  return { ok: true };
}

/**
 * Called by the SMS inbound webhook. Marks all unack notifications for
 * the caregiver in this family within the last 24h as acknowledged.
 */
export async function acknowledgeRecentForCaregiver(
  familyId: string,
  caregiverProfileId: string | null,
): Promise<number> {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const client = supabaseAdmin as any;
  let q = client
    .from("agent_notifications")
    .update({ status: "acknowledged", acknowledged_at: new Date().toISOString() })
    .eq("family_id", familyId)
    .is("acknowledged_at", null)
    .gte("created_at", since);
  if (caregiverProfileId) q = q.eq("caregiver_profile_id", caregiverProfileId);
  const { data, error } = await q.select("id");
  if (error) return 0;
  return (data ?? []).length;
}
