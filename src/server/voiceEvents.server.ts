/**
 * Voice timeline: every spoken line on every device, kept 48 h for debugging.
 * Writes are best-effort and never block sound on the device.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEMO_MASTER_FAMILY_ID, DEMO_SANDBOX_FAMILY_ID } from "@/lib/demo/sandboxPolicy";
import { findDeviceSession, getVerifiedAdminFamily } from "./plannerSync.server";

export const VOICE_EVENT_RETENTION_HOURS = 48;

const isDemoFamily = (id: string) => id === DEMO_MASTER_FAMILY_ID || id === DEMO_SANDBOX_FAMILY_ID;

export type VoiceEventInput = {
  deviceId: string;
  deviceLabel: string | null;
  view: "kid" | "parent";
  kind: string;
  source: string | null;
  trigger: string | null;
  itemId: string | null;
  text: string | null;
  outcome: string;
  reason: string | null;
  occurredAt: string;
  origin?: string | null;
  targets?: string[] | null;
  clientEventId?: string;
};

function cutoffIso() {
  return new Date(Date.now() - VOICE_EVENT_RETENTION_HOURS * 3600_000).toISOString();
}

/** Parents write with their login; a paired child device writes only for its own family. */
async function writer(auth: { accessToken: string | null; deviceToken: string | null }) {
  if (auth.accessToken) {
    try {
      const admin = await getVerifiedAdminFamily(auth.accessToken);
      return { familyId: admin.familyId, userId: admin.userId as string | null };
    } catch { /* fall through to device */ }
  }
  if (auth.deviceToken) {
    const session = await findDeviceSession(auth.deviceToken);
    if (session?.family_id) return { familyId: session.family_id as string, userId: null };
  }
  throw new Error("voice-log-auth-required");
}

export async function recordVoiceEvents(auth: { accessToken: string | null; deviceToken: string | null }, events: VoiceEventInput[]) {
  const admin = await writer(auth);
  if (isDemoFamily(admin.familyId) || !events.length) return { stored: 0 };
  const rows = events.map((e) => ({
    family_id: admin.familyId,
    author_user_id: admin.userId,
    client_event_id: e.clientEventId ?? null,
    origin: e.origin ?? null,
    targets: e.targets ?? null,
    device_id: e.deviceId,
    device_label: e.deviceLabel,
    view: e.view,
    kind: e.kind,
    source: e.source,
    trigger: e.trigger,
    item_id: e.itemId,
    text: e.text,
    outcome: e.outcome,
    reason: e.reason,
    occurred_at: e.occurredAt,
  }));
  const db = supabaseAdmin as any;
  await db.from("voice_events").upsert(rows, { onConflict: "client_event_id", ignoreDuplicates: true });
  await db.from("voice_events").delete().eq("family_id", admin.familyId).lt("occurred_at", cutoffIso());
  return { stored: rows.length };
}

export async function listVoiceEvents(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (isDemoFamily(admin.familyId)) return { retentionHours: VOICE_EVENT_RETENTION_HOURS, items: [] };
  const { data } = await (supabaseAdmin as any)
    .from("voice_events")
    .select("id, device_id, device_label, view, kind, source, trigger, item_id, text, outcome, reason, occurred_at, author_user_id, origin, targets")
    .eq("family_id", admin.familyId)
    .gte("occurred_at", cutoffIso())
    .order("occurred_at", { ascending: false })
    .limit(500);
  const items = (data ?? []) as VoiceEventRow[];
  // Readable names: who owns the device, and who recorded a voice message.
  const authorIds = [...new Set(items.map((r) => r.author_user_id).filter(Boolean))] as string[];
  const msgIds = [...new Set(items.map((r) => /^msg:([0-9a-f-]{36})$/.exec(r.text ?? "")?.[1]).filter(Boolean))] as string[];
  const [profiles, msgs] = await Promise.all([
    authorIds.length ? (supabaseAdmin as any).from("profiles").select("id, display_name").eq("family_id", admin.familyId).in("id", authorIds) : { data: [] },
    msgIds.length ? (supabaseAdmin as any).from("agent_notifications").select("id, created_at, metadata").in("id", msgIds) : { data: [] },
  ]);
  const names = new Map<string, string>((profiles.data ?? []).map((p: any) => [p.id, String(p.display_name ?? "").split(/[\s@]/)[0]]));
  const messages = new Map<string, { sender: string | null; recordedAt: string }>(
    (msgs.data ?? []).map((m: any) => [`msg:${m.id}`, { sender: String(m.metadata?.sender_name ?? "").split(" ")[0] || null, recordedAt: m.created_at }]),
  );
  return {
    retentionHours: VOICE_EVENT_RETENTION_HOURS,
    items: items.map((r) => ({
      ...r,
      author_name: r.author_user_id ? names.get(r.author_user_id) || null : null,
      message: r.text ? messages.get(r.text) ?? null : null,
    })),
  };
}

export type VoiceEventRow = {
  id: string;
  device_id: string;
  device_label: string | null;
  view: string;
  kind: string;
  source: string | null;
  trigger: string | null;
  item_id: string | null;
  text: string | null;
  outcome: string;
  reason: string | null;
  occurred_at: string;
  origin: string | null;
  targets: string[] | null;
  author_user_id: string | null;
};
