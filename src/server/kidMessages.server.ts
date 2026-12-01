/**
 * kidMessages.server — the parent-side inbox of what the child just said.
 *
 * Reads the `kid_talker` rows of `agent_notifications`, plus the two avatars a
 * messaging-style drawer needs: the child's photo and the bear (the bear's face
 * is the app logo and lives in the client bundle, so only the child photo is
 * resolved here).
 *
 * Messages no longer expire: the load horizon is the START OF THE DAY (Berlin),
 * so every sentence the child said today stays visible until a parent dismisses
 * it. The dismiss rules live in `@elija-os/core/kid/childMessages`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { KID_MESSAGE_SOURCE, type KidMessageRow } from "@elija-os/core/kid/childMessages";
import { parseClockMinute } from "@elija-os/core/talk/talkDelivery";
import { PARENT_TALK_SOURCE } from "@elija-os/core/kid/parentTalk";
import { nightInboxStartMs } from "@elija-os/core/kid/nightMode";
import { kidMessageDayWindow } from "@elija-os/core/kid/messageDayWindow";
import { DEFAULT_CHILD_NAME } from "@elija-os/core/tenant/childName";
import { messageVoiceRequest } from "@elija-os/core/voice/voiceModules";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getActiveChildProfile } from "./childProfile.server";
import { resolveAvatarUrl } from "./familyMembers.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import { resolveFamilyLiveDay } from "./dayRollover.server";

export type KidMessagesState = {
  childName: string;
  childPhotoUrl: string | null;
  /** Elija day the sentences belong to (may be a pulled-forward tomorrow). */
  dayKey: string;
  /** 03:00 Berlin of `dayKey` — the load horizon, as an instant. */
  dayStart: string;
  /** Earliest sentence shown: an active night reaches back to its start. */
  inboxStart: string;
  rows: KidMessageRow[];
  /** The signed-in adult's own quiet window (minutes since midnight, Berlin). */
  quietStartMinute: number | null;
  quietEndMinute: number | null;
};

export async function listKidMessages(
  accessToken: string,
  /** History: read one finished day instead of the live inbox. */
  historyDayKey?: string | null,
): Promise<KidMessagesState> {
  const admin = await getVerifiedAdminFamily(accessToken);
  // The horizon follows the DISPLAYED day: pulling tomorrow forward closes the
  // old day's inbox immediately, and the real 03:00 rollover does the same.
  const live = historyDayKey ? null : await resolveFamilyLiveDay(admin.familyId);
  const dayKey = historyDayKey ?? live!.dayKey;
  // A finished day is a record: it ends at its own 03:00 boundary and keeps
  // sentences a parent already dismissed. The window itself is pure logic.
  const window = kidMessageDayWindow(dayKey, {
    history: Boolean(historyDayKey),
    pulledForwardAt: live?.pulledForwardAt ?? null,
  });
  let until = window.until;
  let since = window.since;
  // History: a night belongs to the day it started. Sentences after 03:00
  // until the parent released the morning stay on that evening's record and
  // leave the next day's record.
  if (historyDayKey) {
    const { data: night } = await (supabaseAdmin as any)
      .from("family_settings")
      .select("kid_night_started_at, kid_night_released_at")
      .eq("family_id", admin.familyId)
      .maybeSingle();
    const started = night?.kid_night_started_at ? Date.parse(night.kid_night_started_at) : NaN;
    const released = night?.kid_night_released_at ? Date.parse(night.kid_night_released_at) : NaN;
    if (Number.isFinite(started) && Number.isFinite(released) && released > started) {
      const sinceMs = Date.parse(since);
      const untilMs = until ? Date.parse(until) : Infinity;
      if (started >= sinceMs && started < untilMs && released > untilMs) {
        until = new Date(released).toISOString();
      } else if (started < sinceMs && released > sinceMs) {
        since = new Date(released).toISOString();
      }
    }
  }
  // An active night keeps its sentences visible across the 03:00 rollover.
  if (!historyDayKey) {
    const { data: night } = await (supabaseAdmin as any)
      .from("family_settings")
      .select("kid_night_started_at, kid_night_released_at")
      .eq("family_id", admin.familyId)
      .maybeSingle();
    const startMs = nightInboxStartMs(
      { startedAt: night?.kid_night_started_at ?? null, releasedAt: night?.kid_night_released_at ?? null },
      Date.parse(since),
    );
    since = new Date(startMs).toISOString();
  }

  let query = (supabaseAdmin as any)
    .from("agent_notifications")
    .select("id, body, created_at, acknowledged_at, metadata")
    .eq("family_id", admin.familyId)
    .eq("channel", "web")
    .gte("created_at", since);
  if (until) query = query.lt("created_at", until);
  else query = query.is("acknowledged_at", null);

  const { data } = await query.order("created_at", { ascending: false }).limit(200);



  const rows: KidMessageRow[] = ((data ?? []) as any[])
    .filter((r) => {
      const source = r.metadata?.source ?? null;
      return source === KID_MESSAGE_SOURCE || source === PARENT_TALK_SOURCE;
    })
    .map((r) => ({
      id: r.id,
      body: r.body ?? "",
      createdAt: r.created_at,
      acknowledgedAt: r.acknowledged_at ?? null,
      metadata: r.metadata ?? null,
    }));

  const profile = await getActiveChildProfile(admin.familyId);
  const { data: quiet } = await (supabaseAdmin as any)
    .from("caregiver_profiles")
    .select("quiet_hours_start, quiet_hours_end")
    .eq("family_id", admin.familyId)
    .eq("user_id", admin.userId)
    .eq("is_deleted", false)
    .limit(1)
    .maybeSingle();
  return {
    quietStartMinute: parseClockMinute(quiet?.quiet_hours_start ?? null),
    quietEndMinute: parseClockMinute(quiet?.quiet_hours_end ?? null),
    childName: profile?.displayName ?? DEFAULT_CHILD_NAME,
    childPhotoUrl: await resolveAvatarUrl(profile?.photoPath ?? null),
    dayKey,
    dayStart: window.since,
    inboxStart: since,
    rows,
  };
}

/** Dismiss one message (the X in the drawer). */
export async function dismissKidMessage(
  accessToken: string,
  notificationId: string,
): Promise<{ ok: true }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { error } = await (supabaseAdmin as any)
    .from("agent_notifications")
    .update({ status: "acknowledged", acknowledged_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("kid-message-dismiss-failed");
  return { ok: true };
}

/** Dismiss everything currently in the window ("Alle gelesen"). */
export async function dismissAllKidMessages(accessToken: string): Promise<{ dismissed: number }> {
  const state = await listKidMessages(accessToken);
  for (const row of state.rows) await dismissKidMessage(accessToken, row.id);
  return { dismissed: state.rows.length };
}

/**
 * Signed URL of the clip the Kid View played for one talker sentence, so a
 * parent device can hear the same voice. Family-scoped; null when no clip.
 */
export async function getKidMessageAudio(
  accessToken: string,
  messageId: string,
): Promise<{ url: string | null; urls: string[] }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data: row } = await (supabaseAdmin as any)
    .from("agent_notifications")
    .select("body, metadata")
    .eq("id", messageId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (!row || row.metadata?.source !== KID_MESSAGE_SOURCE) return { url: null, urls: [] };
  const { existingChildSentenceClips, readVoiceSettings, signed } = await import("./voice.server");
  const request = messageVoiceRequest(row.body ?? "", row.metadata ?? null);
  const settings = await readVoiceSettings(admin.familyId);
  const resolved = request.text ? await existingChildSentenceClips(admin.familyId, {
    text: request.text, locale: request.locale, label: request.label,
    ...(request.kind ? { kind: request.kind } : {}),
  }, settings) : null;
  if (resolved?.length) {
    const urls = resolved.flatMap((clip) => clip.url ? [clip.url] : []);
    return { url: urls[0] ?? null, urls };
  }
  const rawKeys = row?.metadata?.voice_clip_keys;
  const key = row?.metadata?.voice_clip_key;
  const keys: string[] = Array.isArray(rawKeys)
    ? rawKeys.filter((k: unknown): k is string => typeof k === "string" && k.length > 0)
    : typeof key === "string" && key
      ? [key]
      : [];
  if (keys.length === 0) return { url: null, urls: [] };
  const { data: clips } = await (supabaseAdmin as any)
    .from("voice_clips")
    .select("phrase_key, storage_path")
    .eq("family_id", admin.familyId)
    .in("phrase_key", keys);
  const pathByKey = new Map<string, string>(
    ((clips ?? []) as Array<{ phrase_key: string; storage_path: string }>).map((c) => [c.phrase_key, c.storage_path]),
  );
  const urls: string[] = [];
  for (const k of keys) {
    const p = pathByKey.get(k);
    if (!p) return { url: null, urls: [] };
    const u = await signed(p);
    if (!u) return { url: null, urls: [] };
    urls.push(u);
  }
  return { url: urls[0] ?? null, urls };
}
