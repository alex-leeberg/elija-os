/**
 * parentTalk.server — a parent speaks to the Kid View from the Live drawer.
 *
 * One row in `agent_notifications` per message (source `parent_talker`), so
 * the Kid View hears it over the realtime channel it already has and the Live
 * protocol shows it at the current activity like every other sentence.
 * Voice messages live in the private `parent-talk` bucket; only signed URLs
 * leave the server.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  isAllowedParentAudioMime,
  isParentAudioDue,
  normalizeFavoriteTitle,
  parentAudioDaysLeft,
  PARENT_AUDIO_MAX_MS,
  PARENT_AUDIO_RETENTION_DAYS,
  PARENT_TALK_SOURCE,
} from "@elija-os/core/kid/parentTalk";
import { isOwnTalkRow, pickDemoTalkPersona } from "@elija-os/core/demo/demoPersona";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEMO_MASTER_FAMILY_ID, DEMO_SANDBOX_FAMILY_ID } from "@/lib/demo/sandboxPolicy";

import { resolveAvatarUrl } from "./familyMembers.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import { resolveFamilyLiveDayKey } from "./dayRollover.server";

const BUCKET = "parent-talk";
const MAX_AUDIO_BYTES = 1_800_000;

const isDemoFamily = (familyId: string) => familyId === DEMO_MASTER_FAMILY_ID || familyId === DEMO_SANDBOX_FAMILY_ID;

/** Demo pair: everyone speaks as the curated "Papa" family member. */
async function demoPersona(familyId: string) {
  const { data } = await (supabaseAdmin as any)
    .from("caregiver_profiles")
    .select("id, role, display_name, metadata")
    .eq("family_id", familyId)
    .eq("is_deleted", false);
  return pickDemoTalkPersona((data ?? []) as any[]);
}

async function sender(userId: string, fallbackName: string | null, familyId: string) {
  if (isDemoFamily(familyId)) {
    const p = await demoPersona(familyId);
    if (p) {
      const photo = p.metadata?.["photo_path"];
      return { name: p.display_name ?? "Papa", avatarRef: typeof photo === "string" ? photo : null, persona: true };
    }
  }
  const { data } = await (supabaseAdmin as any)
    .from("profiles")
    .select("display_name, avatar_url")
    .eq("id", userId)
    .maybeSingle();
  return {
    name: (data?.display_name as string | null) ?? fallbackName ?? null,
    avatarRef: (data?.avatar_url as string | null) ?? null,
    persona: false,
  };
}

export async function getParentTalkSender(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const s = await sender(admin.userId, (admin as any).displayName ?? null, admin.familyId);
  return { name: s.name, avatarUrl: await resolveAvatarUrl(s.avatarRef) };
}

/** A message may only hang on an activity of the family's own live day. */
async function assertLiveDayItem(familyId: string, itemId: string | null) {
  if (!itemId) return;
  const { data: item } = await (supabaseAdmin as any)
    .from("planned_day_items")
    .select("id, planned_day_id")
    .eq("id", itemId)
    .eq("family_id", familyId)
    .maybeSingle();
  if (!item) throw new Error("parent-talk-item-forbidden");
  const { data: day } = await (supabaseAdmin as any)
    .from("planned_days")
    .select("plan_date")
    .eq("id", item.planned_day_id)
    .eq("family_id", familyId)
    .maybeSingle();
  if (!day || day.plan_date !== (await resolveFamilyLiveDayKey(familyId))) throw new Error("parent-talk-item-forbidden");
}

async function insertMessage(
  familyId: string,
  userId: string,
  fallbackName: string | null,
  input: { body: string; plannedDayItemId: string | null; metadata: Record<string, unknown> },
) {
  await assertLiveDayItem(familyId, input.plannedDayItemId);
  const s = await sender(userId, fallbackName, familyId);
  const { data, error } = await (supabaseAdmin as any)
    .from("agent_notifications")
    .insert({
      family_id: familyId,
      channel: "web",
      urgency: "low",
      title: "parent_talker",
      body: input.body,
      status: "sent",
      sent_at: new Date().toISOString(),
      metadata: {
        source: PARENT_TALK_SOURCE,
        planned_day_item_id: input.plannedDayItemId,
        spoken_during_activity: true,
        sender_user_id: userId,
        sender_name: s.name,
        // Avatar refs are re-signed on read by the bubble, so store the ref.
        sender_avatar_ref: s.avatarRef,
        sender_avatar_url: await resolveAvatarUrl(s.avatarRef),
        ...(s.persona ? { demo_persona: "father" } : {}),
        // Public demo never plays strangers' voices on a kid device.
        ...(familyId === DEMO_SANDBOX_FAMILY_ID ? { demo_silent: true } : {}),
        ...input.metadata,
      },
    })
    .select("id, created_at")
    .single();
  if (error || !data) throw new Error("parent-talk-send-failed");
  return { id: data.id as string, createdAt: data.created_at as string, demoSilent: familyId === DEMO_SANDBOX_FAMILY_ID };
}

export async function sendBearAnnouncement(
  accessToken: string,
  input: {
    text: string;
    activeLabel: string | null;
    targetLabel: string | null;
    targetIndex: number;
    plannedDayItemId: string | null;
    promiseKind?: "timer" | "day" | "pause" | null;
    promiseLabel?: string | null;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  return insertMessage(admin.familyId, admin.userId, (admin as any).displayName ?? null, {
    body: input.text,
    plannedDayItemId: input.plannedDayItemId,
    metadata: {
      kind: "bear",
      label: input.activeLabel ?? input.promiseLabel ?? input.text,
      active_label: input.activeLabel,
      target_label: input.targetLabel,
      target_index: input.targetIndex,
      ...(input.promiseKind ? { promise_kind: input.promiseKind } : {}),
    },
  });
}

export async function sendParentAudio(
  accessToken: string,
  input: { base64: string; mime: string; durationMs: number; plannedDayItemId: string | null; caption: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!isAllowedParentAudioMime(input.mime)) throw new Error("parent-audio-format");
  await assertLiveDayItem(admin.familyId, input.plannedDayItemId);
  const bytes = Buffer.from(input.base64, "base64");
  if (!bytes.length || bytes.length > MAX_AUDIO_BYTES) throw new Error("parent-audio-size");
  const durationMs = Math.min(Math.max(0, Math.round(input.durationMs)), PARENT_AUDIO_MAX_MS);
  const ext = input.mime.includes("mp4") || input.mime.includes("aac") ? "m4a" : input.mime.includes("ogg") ? "ogg" : "webm";
  const path = `${admin.familyId}/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: input.mime || "audio/webm", upsert: false });
  if (error) throw new Error("parent-audio-upload-failed");
  return insertMessage(admin.familyId, admin.userId, (admin as any).displayName ?? null, {
    body: input.caption,
    plannedDayItemId: input.plannedDayItemId,
    metadata: { kind: "audio", audio_path: path, audio_mime: input.mime, audio_duration_ms: durationMs },
  });
}

async function ownMessage(familyId: string, id: string) {
  const { data } = await (supabaseAdmin as any)
    .from("agent_notifications")
    .select("id, created_at, metadata")
    .eq("id", id)
    .eq("family_id", familyId)
    .maybeSingle();
  if (!data || data.metadata?.source !== PARENT_TALK_SOURCE) throw new Error("parent-talk-not-found");
  return data as { id: string; created_at: string; metadata: Record<string, unknown> };
}

export async function getParentAudioUrl(accessToken: string, messageId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const row = await ownMessage(admin.familyId, messageId);
  const path = row.metadata["audio_path"];
  if (row.metadata["audio_expired"]) return { url: null, expired: true };
  if (typeof path !== "string") return { url: null };
  const { data } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(path, 300);
  return { url: data?.signedUrl ?? null, expired: false };
}

/** Kid device reports what happened: played, or autoplay blocked (needs a tap). */
export async function ackParentTalk(
  accessToken: string,
  input: { messageId: string; outcome: "played" | "needs_tap"; reason?: string | null; device: string | null; missingParts?: string[] | null; foundParts?: string[] | null },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const row = await ownMessage(admin.familyId, input.messageId);
  if (row.metadata["played_at"] || row.metadata["demo_silent"]) return { ok: true };
  const now = new Date().toISOString();
  const metadata =
    input.outcome === "played"
      ? { ...row.metadata, played_at: now, played_device: input.device }
      : { ...row.metadata, needs_tap_at: now, needs_tap_reason: input.reason ?? null, needs_tap_device: input.device, ...(input.missingParts?.length ? { missing_parts: input.missingParts, found_parts: input.foundParts ?? [] } : {}) };
  const { error } = await (supabaseAdmin as any)
    .from("agent_notifications")
    .update({ metadata })
    .eq("id", input.messageId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("parent-talk-ack-failed");
  return { ok: true };
}

/** Kid device catch-up after waking: fresh, unplayed parent messages. */
export async function listPendingParentTalk(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const since = new Date(Date.now() - 2 * 60_000).toISOString();
  const { data } = await (supabaseAdmin as any)
    .from("agent_notifications")
    .select("id, body, created_at, metadata")
    .eq("family_id", admin.familyId)
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(20);
  return {
    rows: ((data ?? []) as any[])
      .filter((r) => r.metadata?.source === PARENT_TALK_SOURCE)
      .map((r) => ({ id: r.id as string, body: (r.body ?? "") as string, createdAt: r.created_at as string, metadata: r.metadata })),
  };
}

/* ── Voice history, automatic deletion and favourites ─────────────────── */

type AudioRow = { id: string; created_at: string; body: string | null; metadata: Record<string, any> };

async function familyAudioRows(familyId: string): Promise<AudioRow[]> {
  const { data } = await (supabaseAdmin as any)
    .from("agent_notifications")
    .select("id, created_at, body, metadata")
    .eq("family_id", familyId)
    .eq("metadata->>source", PARENT_TALK_SOURCE)
    .eq("metadata->>kind", "audio")
    .order("created_at", { ascending: false })
    .limit(500);
  return (data ?? []) as AudioRow[];
}

/**
 * Deletes recordings past their retention. A file stays while any pinned
 * favourite (or a resend of one) still points at it; the row stays as history.
 */
export async function purgeExpiredParentAudio(familyId: string, rows?: AudioRow[]) {
  const all = rows ?? (await familyAudioRows(familyId));
  const now = Date.now();
  const keep = new Set(
    all.filter((r) => !isParentAudioDue(r.created_at, r.metadata, now) && r.metadata["audio_path"]).map((r) => r.metadata["audio_path"] as string),
  );
  const due = all.filter((r) => isParentAudioDue(r.created_at, r.metadata, now));
  const paths = [...new Set(due.map((r) => r.metadata["audio_path"]).filter((p): p is string => typeof p === "string" && !keep.has(p)))];
  if (paths.length) await supabaseAdmin.storage.from(BUCKET).remove(paths);
  for (const r of due) {
    const { audio_path: _gone, ...rest } = r.metadata;
    void _gone;
    const metadata = { ...rest, audio_expired: true, audio_expired_at: new Date(now).toISOString() };
    await (supabaseAdmin as any).from("agent_notifications").update({ metadata }).eq("id", r.id).eq("family_id", familyId);
    r.metadata = metadata;
  }
  return { expired: due.length };
}

export async function listParentAudioHistory(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const rows = await familyAudioRows(admin.familyId);
  await purgeExpiredParentAudio(admin.familyId, rows);
  const now = Date.now();
  const mine = rows.filter((r) => isOwnTalkRow(r.metadata, { demoFamily: isDemoFamily(admin.familyId), userId: admin.userId }) && !r.metadata["resent_from"] && !r.metadata["audio_expired"]);
  return {
    retentionDays: PARENT_AUDIO_RETENTION_DAYS,
    items: mine.map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      durationMs: Number(r.metadata["audio_duration_ms"] ?? 0),
      favoriteTitle: (r.metadata["favorite_title"] as string | null) ?? null,
      daysLeft: parentAudioDaysLeft(r.created_at, r.metadata, now),
    })),
  };
}

async function ownAudio(familyId: string, userId: string, id: string) {
  const row = await ownMessage(familyId, id);
  if (row.metadata["kind"] !== "audio" || !isOwnTalkRow(row.metadata, { demoFamily: isDemoFamily(familyId), userId }) || row.metadata["resent_from"]) {
    throw new Error("parent-talk-not-found");
  }
  if (row.metadata["audio_expired"]) throw new Error("parent-audio-expired");
  return row;
}

/** Pin with a title, or unpin (title null) — unpinning restarts the deletion clock. */
export async function setParentAudioFavorite(accessToken: string, input: { messageId: string; title: string | null }) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const row = await ownAudio(admin.familyId, admin.userId, input.messageId);
  let metadata: Record<string, unknown>;
  if (input.title === null) {
    const { favorite_title: _t, ...rest } = row.metadata;
    void _t;
    metadata = { ...rest, retention_from: new Date().toISOString() };
  } else {
    const title = normalizeFavoriteTitle(input.title);
    if (!title) throw new Error("parent-audio-title-required");
    metadata = { ...row.metadata, favorite_title: title };
  }
  const { error } = await (supabaseAdmin as any)
    .from("agent_notifications")
    .update({ metadata })
    .eq("id", input.messageId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("parent-audio-favorite-failed");
  return { ok: true };
}

/** Delete one of the parent's own recordings now: file, message and its resends. */
export async function deleteParentAudio(accessToken: string, input: { messageId: string }) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const row = await ownMessage(admin.familyId, input.messageId);
  if (row.metadata["kind"] !== "audio" || !isOwnTalkRow(row.metadata, { demoFamily: isDemoFamily(admin.familyId), userId: admin.userId }) || row.metadata["resent_from"]) {
    throw new Error("parent-talk-not-found");
  }
  const path = row.metadata["audio_path"];
  if (typeof path === "string" && path) {
    const { error: rmError } = await supabaseAdmin.storage.from(BUCKET).remove([path]);
    if (rmError) throw new Error("parent-audio-delete-failed");
  }
  const db = supabaseAdmin as any;
  await db.from("agent_notifications").delete().eq("family_id", admin.familyId).eq("metadata->>resent_from", row.id);
  const { error } = await db.from("agent_notifications").delete().eq("id", row.id).eq("family_id", admin.familyId);
  if (error) throw new Error("parent-audio-delete-failed");
  return { ok: true };
}

/** Play a pinned favourite again: a fresh message pointing at the same file. */
export async function resendParentFavorite(accessToken: string, input: { messageId: string; plannedDayItemId: string | null }) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const row = await ownAudio(admin.familyId, admin.userId, input.messageId);
  const title = row.metadata["favorite_title"];
  if (typeof title !== "string" || !title) throw new Error("parent-audio-not-favorite");
  return insertMessage(admin.familyId, admin.userId, (admin as any).displayName ?? null, {
    body: title,
    plannedDayItemId: input.plannedDayItemId,
    metadata: {
      kind: "audio",
      audio_path: row.metadata["audio_path"],
      audio_mime: row.metadata["audio_mime"],
      audio_duration_ms: row.metadata["audio_duration_ms"],
      resent_from: row.id,
      favorite_title: null,
      // A resend is a pointer, not a recording: it never owns retention.
      retention_from: row.created_at,
    },
  });
}
