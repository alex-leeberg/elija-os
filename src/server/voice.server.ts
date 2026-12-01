/**
 * voice.server — the bear's voice production line.
 *
 * Design in one sentence: every spoken line is produced ONCE, stored in the
 * private `voice-clips` bucket, and from then on replayed from cache — free,
 * instant and offline-capable. There is no live TTS on tap.
 *
 * Charging happens per activity label ("clip pack"), never per playback.
 *
 * SECURITY: server-only. Never import from a client surface.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  clipKey,
  clipStoragePath,
  normalizeSpokenText,
} from "@elija-os/core/voice/clipKey";
import {
  labelClipPlan,
  speakerFor,
  buildSentence,
  type UtteranceKind,
  type VoiceLocale,
  type VoiceSpeaker,
} from "@elija-os/core/voice/utterance";
import {
  canRecordVoiceInLocale,
  defaultVoiceLocalesFor,
  filterCanonicalConcepts,
  modularCarrierSpecs,
  modularSegmentsFor,
  resolveSentenceAudio,
  prepareTtsText,
  PRIMARY_VOICE_LOCALE,
} from "@elija-os/core/voice/voiceModules";
import {
  ACTIVITY_SENTENCE_TEMPLATES,
  BEAR_RERECORD_KINDS,
  backupPathForClip,
  evaluateReRecordFairUse,
  filterRequestsByTarget,
  pickCockpitPreviewPath,
  resolvePronunciationTtsText,
  type FairUseStatus,
  type ReRecordTarget,
} from "@elija-os/core/voice/reRecordPolicy";
import { talkPhrase, type TalkAreaId, type TalkPhraseId } from "@elija-os/core/talk/talkBoard";
import { TALK_SPEAKER, allTalkTexts, talkPhraseText } from "@elija-os/core/talk/talkUtterance";
import { activeTalkWordings, resolveTalkWording } from "@elija-os/core/talk/talkWording";
import { loadTalkWordingRows } from "./talkWording.server";
import { FOCUS_PHRASES, focusPhraseText } from "@elija-os/core/kid/focusMode";

import { talkSignalFor, type TalkSignal, type TalkUrgency } from "@elija-os/core/talk/talkSignals";
import { decideTalkEnergyBooking } from "@elija-os/core/energy/talkEnergyBooking";
import { decideTalkDelivery, parseClockMinute } from "@elija-os/core/talk/talkDelivery";
import { berlinMinutesOfDay } from "@elija-os/core/time/berlinNow";
import { getTalkDynamicTiles } from "./talkDynamic.server";
import { VOICE_PACK_ACTION } from "@elija-os/core/voice/voicePricing";
import { KID_MESSAGE_SOURCE } from "@elija-os/core/kid/childMessages";
import { DEFAULT_CHILD_NAME } from "@elija-os/core/tenant/childName";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { nextVoiceState } from "@elija-os/core/voice/voiceState";
import {
  VOICE_RECORD_MAX_ATTEMPTS,
  VOICE_RECORD_RETRY_DELAY_MS,
  shouldRetryVoiceRecording,
  voiceRecordFailureState,
} from "@elija-os/core/voice/voiceRecordRetry";
import type { ChildVoiceSample, ChildVoiceStatus } from "@elija-os/core/voice/childVoiceFlow";
import { isSandboxBlocked } from "@/lib/demo/sandboxPolicy";
import { assertFishForAction, chargeFixedFish } from "./aiBudget.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import { pushToUser } from "./webPush.server";
import { fetchAllRows } from "./fetchAllRows";
import { isVoiceQuotaError } from "@elija-os/core/voice/voiceQuota";
import { rankManifestClips } from "@elija-os/core/voice/manifestPriority";

const db = () => supabaseAdmin as any;

export const VOICE_BUCKET = "voice-clips";
const SIGNED_URL_TTL_SECONDS = 6 * 60 * 60;

/**
 * The bear's voice is hard-wired: a deep, warm, calm narrator. Consistency is
 * the therapeutic value here — a child must never meet a new bear.
 * (ElevenLabs "George".)
 */
export const BEAR_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb";
import { bearVoiceFor } from "@elija-os/core/voice/bearVoice";
import { childVoiceFor } from "@elija-os/core/voice/childVoice";

/** Curated child-talker voices. No free-text voice ids, ever. */
export const CHILD_VOICE_OPTIONS = [
  { id: "pFZP5JQG7iQjIQuC4Bku", key: "lily" },
  { id: "Xb7hH8MSUJpSbSDYk0k2", key: "alice" },
  { id: "TX3LPaxmHKxFdv7VOQHJ", key: "liam" },
  { id: "SAz9YHcvj6GT2YYXdXww", key: "river" },
] as const;

export type VoiceSettings = {
  voiceEnabled: boolean;
  autoAnnounce: boolean;
  tapToSpeak: boolean;
  childTalker: boolean;
  /**
   * The voice actually used for the child's sentences. When the family has a
   * cloned voice AND switched to it, this IS the cloned voice id — everything
   * downstream (clip keys, manifest filtering) then points at the real voice
   * without any extra branching.
   */
  childVoiceId: string;
  bearVoiceId: string;
  /** Premium "voice of your child": consent, samples, generated voice. */
  childVoice: ChildVoiceStatus;
};

const CHILD_VOICE_DEFAULT: ChildVoiceStatus = {
  introSeenAt: null,
  consentAt: null,
  samples: [],
  clonedVoiceId: null,
  mode: "preset",
};

/** Snippets are stored as JSON; anything malformed is simply ignored. */
function readSamples(raw: unknown): ChildVoiceSample[] {
  if (!Array.isArray(raw)) return [];
  const out: ChildVoiceSample[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const path = typeof row.path === "string" ? row.path : "";
    if (!path) continue;
    const seconds = typeof row.seconds === "number" && Number.isFinite(row.seconds)
      ? Math.max(0, row.seconds)
      : 0;
    const source =
      row.source === "upload" || row.source === "repeat"
        ? (row.source as ChildVoiceSample["source"])
        : "record";
    out.push({ path, seconds, source });
  }
  return out;
}

const DEFAULTS: VoiceSettings = {
  voiceEnabled: false,
  autoAnnounce: true,
  tapToSpeak: true,
  childTalker: true,
  childVoiceId: CHILD_VOICE_OPTIONS[0].id,
  bearVoiceId: BEAR_VOICE_ID,
  childVoice: CHILD_VOICE_DEFAULT,
};

function normalizeChildVoice(id: unknown): string {
  const value = typeof id === "string" ? id : "";
  return CHILD_VOICE_OPTIONS.some((v) => v.id === value) ? value : DEFAULTS.childVoiceId;
}

export async function readVoiceSettings(familyId: string): Promise<VoiceSettings> {
  const { data } = await db()
    .from("family_settings")
    .select(
      "kid_view_voice_enabled, voice_auto_announce, voice_tap_to_speak, voice_child_talker, voice_child_voice_id, child_voice_intro_at, child_voice_consent_at, child_voice_samples, child_cloned_voice_id, child_voice_mode",
    )
    .eq("family_id", familyId)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return { ...DEFAULTS };
  const clonedVoiceId =
    typeof data.child_cloned_voice_id === "string" && data.child_cloned_voice_id.trim()
      ? data.child_cloned_voice_id.trim()
      : null;
  const childVoice: ChildVoiceStatus = {
    consentAt: typeof data.child_voice_consent_at === "string" ? data.child_voice_consent_at : null,
    introSeenAt: typeof data.child_voice_intro_at === "string" ? data.child_voice_intro_at : null,
    samples: readSamples(data.child_voice_samples),
    clonedVoiceId,
    mode: data.child_voice_mode === "cloned" && clonedVoiceId ? "cloned" : "preset",
  };
  return {
    voiceEnabled: data.kid_view_voice_enabled === true,
    autoAnnounce: data.voice_auto_announce !== false,
    tapToSpeak: data.voice_tap_to_speak !== false,
    childTalker: data.voice_child_talker !== false,
    // The cloned voice wins once the family switched to it.
    childVoiceId:
      childVoice.mode === "cloned" && childVoice.clonedVoiceId
        ? childVoice.clonedVoiceId
        : normalizeChildVoice(data.voice_child_voice_id),
    bearVoiceId: BEAR_VOICE_ID,
    childVoice,
  };
}

export async function getVoiceSettings(accessToken: string): Promise<VoiceSettings> {
  const admin = await getVerifiedAdminFamily(accessToken);
  return readVoiceSettings(admin.familyId);
}

export async function saveVoiceSettings(
  accessToken: string,
  patch: Partial<Omit<VoiceSettings, "bearVoiceId">>,
): Promise<VoiceSettings> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const update: Record<string, unknown> = {};
  if (patch.voiceEnabled !== undefined) update.kid_view_voice_enabled = patch.voiceEnabled;
  if (patch.autoAnnounce !== undefined) update.voice_auto_announce = patch.autoAnnounce;
  if (patch.tapToSpeak !== undefined) update.voice_tap_to_speak = patch.tapToSpeak;
  if (patch.childTalker !== undefined) update.voice_child_talker = patch.childTalker;
  if (patch.childVoiceId !== undefined) {
    update.voice_child_voice_id = normalizeChildVoice(patch.childVoiceId);
  }
  if (Object.keys(update).length > 0) {
    const { error } = await db()
      .from("family_settings")
      .update(update)
      .eq("family_id", admin.familyId);
    if (error) throw new Error(`voice-settings-write-failed: ${error.message}`);
  }
  return readVoiceSettings(admin.familyId);
}

/* ------------------------------------------------------------------ */
/* Clip production                                                    */
/* ------------------------------------------------------------------ */

export type VoiceClip = {
  phraseKey: string;
  kind: UtteranceKind | "custom";
  speaker: VoiceSpeaker;
  locale: VoiceLocale;
  text: string;
  url: string | null;
};

type ClipRequest = {
  kind: UtteranceKind | "custom";
  speaker: VoiceSpeaker;
  text: string;
  /** Optional pronunciation override sent to TTS; `text` stays the cache key. */
  ttsText?: string;
  isCarrierPrefix?: boolean;
};

/** "" = no recorded child voice in this language (device voice instead). */
function childVoiceForSettings(locale: VoiceLocale, settings: VoiceSettings): string {
  return (
    childVoiceFor(locale, {
      mode: settings.childVoice.mode,
      clonedVoiceId: settings.childVoice.clonedVoiceId,
      presetVoiceId: settings.childVoiceId,
    }) ?? ""
  );
}

function identityFor(
  req: ClipRequest,
  locale: VoiceLocale,
  settings: VoiceSettings,
) {
  const voiceId = req.speaker === "child" ? childVoiceForSettings(locale, settings) : bearVoiceFor(locale);
  return { locale, speaker: req.speaker, voiceId, text: normalizeSpokenText(req.text) };
}

export async function signed(path: string): Promise<string | null> {
  const { data } = await supabaseAdmin.storage
    .from(VOICE_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  return data?.signedUrl ?? null;
}

/** Read-only shared lookup: current family voice + locale, full sentence first.
 * Used both when sending a child intent and replaying old parent messages.
 */
export async function existingChildSentenceClips(
  familyId: string,
  input: { text: string; locale: VoiceLocale; kind?: UtteranceKind; label?: string | null },
  settings: VoiceSettings,
): Promise<VoiceClip[] | null> {
  const voiceId = childVoiceForSettings(input.locale, settings);
  if (!voiceId) return null;
  const segments = input.kind ? modularSegmentsFor(input.kind, input.label, input.locale) : null;
  const texts = [input.text, ...(segments ?? [])];
  const keyFor = (text: string) => clipKey({ text, locale: input.locale, speaker: "child", voiceId });
  const { data: rows, error } = await db().from("voice_clips")
    .select("phrase_key, storage_path")
    .eq("family_id", familyId)
    .in("phrase_key", texts.map(keyFor));
  if (error) return null;
  const paths = new Map<string, string>(
    ((rows ?? []) as Array<{ phrase_key: string; storage_path: string }>).map((row) => [row.phrase_key, row.storage_path]),
  );
  return resolveSentenceAudio<VoiceClip>(input.text,
    input.kind ? { kind: input.kind, label: input.label, locale: input.locale } : undefined,
    async (text) => {
      const phraseKey = keyFor(text);
      const path = paths.get(phraseKey);
      if (!path) return null;
      const url = await signed(path);
      return url ? { phraseKey, text, url, locale: input.locale, speaker: "child", kind: input.kind ?? "custom" } : null;
    });
}

/** Automatic production uses reusable carriers/labels only after cached
 * full recordings and complete chains have been exhausted. Full-sentence
 * regeneration remains an explicit action in the recording drawer.
 */
async function childSentenceClips(
  familyId: string,
  input: { kind: UtteranceKind; label: string; locale: VoiceLocale },
  settings: VoiceSettings,
): Promise<VoiceClip[]> {
  const text = buildSentence(input.kind, input.label, input.locale);
  if (!text) return [];
  const existing = await existingChildSentenceClips(familyId, { ...input, text }, settings);
  if (existing) return existing;
  if (!settings.childTalker) return [];
  const segments = modularSegmentsFor(input.kind, input.label, input.locale);
  const requests: ClipRequest[] = (segments ?? [text]).map((part) => ({
    kind: input.kind, speaker: "child", text: part,
    isCarrierPrefix: modularCarrierSpecs(input.locale).some((spec) => spec.speaker === "child" && spec.text === part && spec.isPrefix),
  }));
  const produced = await ensureClips(familyId, input.locale, requests, { chargeUnits: segments ? 0 : 1 });
  // Never expose a successful carrier if the label failed to synthesize.
  return produced.length === requests.length && produced.every((clip) => clip.url) ? produced : [];
}

export async function synthesize(
  text: string,
  voiceId: string,
  opts?: { isCarrierPrefix?: boolean },
): Promise<ArrayBuffer> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("voice-missing-ELEVENLABS_API_KEY");
  const ttsText = prepareTtsText(text, opts);
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: ttsText,
        model_id: "eleven_multilingual_v2",
        // Calm, steady, protective: high stability, no theatrics, slightly
        // slower than default so a child can follow every word.
        voice_settings: {
          stability: 0.75,
          similarity_boost: 0.8,
          style: 0.15,
          use_speaker_boost: true,
          speed: 0.92,
        },
      }),
    },
  );
  if (!res.ok) {
    const body = await res.text();
    if (isVoiceQuotaError(res.status, body)) {
      const { alertVoiceQuotaExhausted } = await import("./voiceQuotaAlert.server");
      await alertVoiceQuotaExhausted(res.status);
    }
    throw new Error(`voice-tts-failed [${res.status}]: ${body}`);
  }
  return res.arrayBuffer();
}

/**
 * Return every requested clip, producing the missing ones.
 *
 * `chargeUnits` is the number of fish-charged units this batch represents
 * (one per activity label). Charging happens only for units that actually had
 * to be produced, and only after the upload succeeded.
 */
async function ensureClips(
  familyId: string,
  locale: VoiceLocale,
  requests: ClipRequest[],
  options: { chargeUnits: number; conceptId?: string | null; overwrite?: boolean } = { chargeUnits: 0 },
): Promise<VoiceClip[]> {
  const settings = await readVoiceSettings(familyId);
  const client = db();

  const wanted = requests
    .map((req) => ({ req, identity: identityFor(req, locale, settings) }))
    .filter((entry) => entry.identity.text.length > 0 && entry.identity.voiceId.length > 0);
  if (wanted.length === 0) return [];

  const keys = wanted.map((entry) => clipKey(entry.identity));
  const { data: existingRows } = await client
    .from("voice_clips")
    .select("phrase_key, storage_path")
    .eq("family_id", familyId)
    .in("phrase_key", keys);

  const pathByKey = new Map<string, string>(
    ((existingRows ?? []) as Array<{ phrase_key: string; storage_path: string }>).map((r) => [
      r.phrase_key,
      r.storage_path,
    ]),
  );

  const missing = options.overwrite
    ? wanted
    : wanted.filter((entry) => !pathByKey.has(clipKey(entry.identity)));

  if (missing.length > 0) {
    // The public sandbox plays pre-seeded clips only; it never spends credits.
    if (isSandboxBlocked(familyId, "ai-spend")) {
      // Fall through with whatever exists; missing lines stay silent.
    } else {
      const units = Math.max(0, Math.floor(options.chargeUnits));
      for (let i = 0; i < units; i += 1) {
        await assertFishForAction(familyId, VOICE_PACK_ACTION as any);
      }
      for (const entry of missing) {
        const key = clipKey(entry.identity);
        const path = clipStoragePath(familyId, entry.identity);
        const audio = await synthesize(entry.req.ttsText ?? entry.identity.text, entry.identity.voiceId, {
          isCarrierPrefix: entry.req.isCarrierPrefix,
        });
        const { error: upErr } = await supabaseAdmin.storage
          .from(VOICE_BUCKET)
          .upload(path, audio, { contentType: "audio/mpeg", upsert: true });
        if (upErr) throw new Error(`voice-upload-failed: ${upErr.message}`);
        const { error: insErr } = await client.from("voice_clips").insert({
          family_id: familyId,
          phrase_key: key,
          locale: entry.identity.locale,
          speaker: entry.identity.speaker,
          voice_id: entry.identity.voiceId,
          spoken_text: entry.identity.text,
          storage_path: path,
          concept_id: options.conceptId ?? null,
        });
        if (insErr && !`${insErr.message}`.includes("duplicate key")) {
          throw new Error(`voice-clip-row-failed: ${insErr.message}`);
        }
        pathByKey.set(key, path);
      }
      for (let i = 0; i < units; i += 1) {
        await chargeFixedFish(familyId, VOICE_PACK_ACTION as any);
      }
    }
  }

  const out: VoiceClip[] = [];
  for (const entry of wanted) {
    const key = clipKey(entry.identity);
    const path = pathByKey.get(key);
    out.push({
      phraseKey: key,
      kind: entry.req.kind,
      speaker: entry.identity.speaker,
      locale,
      text: entry.identity.text,
      url: path ? await signed(path) : null,
    });
  }
  return out;
}

const GLOBAL_LINES: UtteranceKind[] = [
  "dayDone",
  "nightStill",
  "askFood",
  "askWeight",
  "askMedication",
  "askSleep",
  "askBowel",
  "askNote",
];

/**
 * Everything the Kid View needs for a set of activity labels: the six spoken
 * lines per label plus the two label-free lines. One fish per label that had
 * to be produced.
 */
export async function ensureVoiceClips(
  accessToken: string,
  input: { labels: string[]; locale: VoiceLocale },
): Promise<{ clips: VoiceClip[]; settings: VoiceSettings }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const settings = await readVoiceSettings(admin.familyId);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";

  const labels = Array.from(
    new Set(input.labels.map((l) => normalizeSpokenText(l)).filter(Boolean)),
  ).slice(0, 40);

  const clips: VoiceClip[] = [];

  const globals: ClipRequest[] = GLOBAL_LINES.flatMap((kind) => {
    const text = buildSentence(kind, null, locale);
    return text ? [{ kind, speaker: speakerFor(kind), text }] : [];
  });
  clips.push(...(await ensureClips(admin.familyId, locale, globals, { chargeUnits: 1 })));

  await ensureCarrierClips(admin.familyId, locale);

  for (const label of labels) {
    const cleanLabel = normalizeSpokenText(label).replace(/[.!?]+$/g, "").trim();
    if (!cleanLabel) continue;
    const requests: ClipRequest[] = [
      { kind: "custom", speaker: "bear", text: cleanLabel },
      { kind: "custom", speaker: "child", text: cleanLabel },
    ];
    clips.push(
      ...(await ensureClips(admin.familyId, locale, requests, { chargeUnits: 1 })),
    );
  }

  return { clips, settings };
}

/** What this family uses most: today's plan labels + the child's own sentences (60 days). */
async function manifestPrioritySignals(familyId: string): Promise<{ todayLabels: string[]; usage: Map<string, number> }> {
  const usage = new Map<string, number>();
  const todayLabels: string[] = [];
  try {
    const { elijaDayKey } = await import("@elija-os/core/time/berlinNow");
    const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
    const [{ data: said }, { data: day }] = await Promise.all([
      db().from("agent_notifications").select("body, metadata").eq("family_id", familyId)
        .gte("created_at", since).order("created_at", { ascending: false }).range(0, 999),
      db().from("planned_days").select("id").eq("family_id", familyId).eq("plan_date", elijaDayKey()).eq("is_deleted", false).maybeSingle(),
    ]);
    for (const r of (said ?? []) as Array<{ body: string | null; metadata: any }>) {
      if (r.metadata?.source !== "kid_talker" || !r.body) continue;
      usage.set(r.body, (usage.get(r.body) ?? 0) + 1);
    }
    if (day?.id) {
      const { data: items } = await db().from("planned_day_items").select("label").eq("planned_day_id", day.id).eq("is_deleted", false).range(0, 999);
      for (const i of (items ?? []) as Array<{ label: string | null }>) if (i.label) todayLabels.push(i.label);
    }
  } catch {
    /* priority is an optimisation only — the full manifest still loads */
  }
  return { todayLabels, usage };
}

/**
 * Read-only manifest: every clip this family already owns, with fresh signed
 * URLs. Free, and the path the Kid View uses on every start.
 */
export async function getVoiceManifest(
  accessToken: string,
  input: { locale: VoiceLocale },
): Promise<{ clips: VoiceClip[]; settings: VoiceSettings }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const settings = await readVoiceSettings(admin.familyId);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  if ((settings.voiceEnabled || settings.childTalker) && !isSandboxBlocked(admin.familyId, "ai-spend")) {
    await ensureCarrierClips(admin.familyId, locale).catch(() => {});
  }
  // Families own thousands of clips; the Data API silently stops at 1000, which
  // left whole activities without a voice in the Kid View.
  const { data } = await fetchAllRows((from, to) =>
    db()
      .from("voice_clips")
      .select("phrase_key, speaker, voice_id, spoken_text, storage_path")
      .eq("family_id", admin.familyId)
      .eq("locale", locale)
      .order("id", { ascending: true })
      .range(from, to),
  );

  const rows = (data ?? []) as Array<{
    phrase_key: string;
    speaker: VoiceSpeaker;
    voice_id: string;
    spoken_text: string;
    storage_path: string;
  }>;

  const active = rows.filter((r) =>
    r.speaker === "child"
      ? r.voice_id === childVoiceForSettings(locale, settings)
      : r.voice_id === bearVoiceFor(locale),
  );

  // One batch call instead of one round-trip per clip: a family with a full
  // week of activities owns hundreds of lines, and the Kid View must not wait.
  const signedByPath = new Map<string, string>();
  if (active.length > 0) {
    const paths = Array.from(new Set(active.map((r) => r.storage_path)));
    for (let i = 0; i < paths.length; i += 1000) {
      const { data: urls } = await supabaseAdmin.storage
        .from(VOICE_BUCKET)
        .createSignedUrls(paths.slice(i, i + 1000), SIGNED_URL_TTL_SECONDS);
      for (const entry of urls ?? []) {
        if (entry.path && entry.signedUrl) signedByPath.set(entry.path, entry.signedUrl);
      }
    }
  }

  const signals = await manifestPrioritySignals(admin.familyId);
  const ordered = rankManifestClips(
    active.map((r) => ({ ...r, text: r.spoken_text })),
    {
      ...signals,
      carrierTexts: modularCarrierSpecs(locale).map((s) => s.text),
    },
  );
  const clips: VoiceClip[] = ordered.map((row) => ({
    phraseKey: row.phrase_key,
    kind: "custom" as const,
    speaker: row.speaker,
    locale,
    text: row.spoken_text,
    url: signedByPath.get(row.storage_path) ?? null,
  }));
  return { clips, settings };

}

/**
 * One short sample line per voice, so a parent can hear a voice before making
 * it their child's. Produced once per family and voice, then replayed from the
 * same cache as everything else — no fish, no repeat cost.
 */
export async function previewVoice(
  accessToken: string,
  input: { voiceId: string; speaker: VoiceSpeaker; locale: VoiceLocale },
): Promise<{ clip: VoiceClip | null }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const text =
    input.speaker === "child"
      ? locale === "en"
        ? "I want to go to the garden."
        : "Ich möchte in den Garten."
      : locale === "en"
        ? "Now garden."
        : "Jetzt Garten.";

  const settings = await readVoiceSettings(admin.familyId);
  const identity = {
    locale,
    speaker: input.speaker,
    voiceId: input.speaker === "child" ? input.voiceId || settings.childVoiceId : bearVoiceFor(locale),
    text: normalizeSpokenText(text),
  };
  const path = clipStoragePath(admin.familyId, identity);
  const key = clipKey(identity);

  const { data: existing } = await db()
    .from("voice_clips")
    .select("phrase_key, storage_path")
    .eq("family_id", admin.familyId)
    .eq("phrase_key", key)
    .maybeSingle();

  if (!existing) {
    // This path does not go through `ensureClips`, so it needs its own gate:
    // a public-demo visitor may replay a stored sample, never produce one.
    const { assertSandboxAllowed } = await import("./demoSandbox.server");
    assertSandboxAllowed(admin.familyId, "ai-spend");
    const audio = await synthesize(text, identity.voiceId);
    const { error: upErr } = await supabaseAdmin.storage
      .from(VOICE_BUCKET)
      .upload(path, audio, { contentType: "audio/mpeg", upsert: true });
    if (upErr) throw new Error(`voice-upload-failed: ${upErr.message}`);
    await db().from("voice_clips").insert({
      family_id: admin.familyId,
      phrase_key: key,
      speaker: input.speaker,
      locale,
      voice_id: identity.voiceId,
      spoken_text: identity.text,
      storage_path: path,
    });
  }

  return {
    clip: {
      phraseKey: key,
      kind: "custom",
      speaker: input.speaker,
      locale,
      text: identity.text,
      url: await signed(existing?.storage_path ?? path),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Kid talker — the child's voice reaches the parents                 */
/* ------------------------------------------------------------------ */

async function childDisplayName(familyId: string): Promise<string> {
  const { data } = await db()
    .from("child_profiles")
    .select("display_name")
    .eq("family_id", familyId)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  const name = typeof data?.display_name === "string" ? data.display_name.trim() : "";
  return name || DEFAULT_CHILD_NAME;
}

/**
 * Speak one of the child's closed-kit sentences and tell every parent about it.
 *
 * Returns the clip so the Kid View can play it; the notification fan-out is
 * best-effort and never blocks the child's screen.
 */
export async function speakChildIntent(
  accessToken: string,
  input: {
    kind: "refuse" | "pause" | "continue" | "help" | "delay" | "want" | "ate" | "notAte" | "drank" | "notDrank" | "tookMedicine" | "notTookMedicine";
    label: string;
    locale: VoiceLocale;
    /**
     * Push endpoint of the device the child is holding. It is excluded from
     * the fan-out: a message from the child must never pop up on the child's
     * own screen.
     */
    excludePushEndpoint?: string | null;
    /** The card that was open on the child's screen while it spoke. */
    plannedDayItemId?: string | null;
  },
): Promise<{ clip: VoiceClip | null; clips: VoiceClip[]; notified: number }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const settings = await readVoiceSettings(admin.familyId);

  const text = buildSentence(input.kind, input.label, locale);
  if (!text) return { clip: null, clips: [], notified: 0 };

  let clip: VoiceClip | null = null;
  let voiceClipKeys: string[] = [];
  let clips: VoiceClip[] = [];
  {
    // Producing the voice is a convenience. A failure here (no credits, demo
    // sandbox, TTS hiccup) must never swallow the message or its energy
    // booking — the child spoke, so the parents see it.
    try {
      clips = await childSentenceClips(admin.familyId, { kind: input.kind, label: input.label, locale }, settings);
      clip = clips.length === 1 ? clips[0] ?? null : null;
      voiceClipKeys = clips.map((c) => c.phraseKey);
    } catch (err) {
      console.error("[voice] child-intent-clip-failed", err instanceof Error ? err.message : err);
    }
  }

  const notified = await notifyParents(admin.familyId, text, {
    kind: input.kind,
    label: normalizeSpokenText(input.label),
    excludePushEndpoint: input.excludePushEndpoint ?? null,
    plannedDayItemId: input.plannedDayItemId ?? null,
    duringActivity: input.plannedDayItemId ? true : false,
    voiceClipKey: clip?.phraseKey ?? null,
    voiceClipKeys: voiceClipKeys.length > 0 ? voiceClipKeys : null,
    voiceLocale: locale,
  });
  return { clip, clips, notified };
}

/** In-app "Bear says" row for every parent + a silent push to their phones. */
async function notifyParents(
  familyId: string,
  sentence: string,
  meta: {
    kind: string;
    label: string;
    excludePushEndpoint: string | null;
    signal?: TalkSignal | null;
    eventId?: string | null;
    /** Anchor: the activity that was running when the sentence happened. */
    plannedDayItemId?: string | null;
    /** True when the sentence was spoken WHILE that card was open. */
    duringActivity?: boolean;
    /** The clip the Kid View played — lets parent devices replay the same voice. */
    voiceClipKey?: string | null;
    /** Ordered modular clip keys when spoken as a carrier + label chain. */
    voiceClipKeys?: string[] | null;
    voiceLocale?: VoiceLocale;
  },
): Promise<number> {
  const client = db();
  const name = await childDisplayName(familyId);
  const title = name;
  const body = `„${sentence}“`;

  const dedupeKey = meta.eventId
    ? `kid_talker:event:${meta.eventId}`
    : `kid_talker:${sentence}:${Math.floor(Date.now() / 60_000)}`;
  const { data: existing } = await client
    .from("agent_notifications")
    .select("id")
    .eq("family_id", familyId)
    .eq("dedupe_key", dedupeKey)
    .maybeSingle();
  if (existing?.id) return 0;

  // Quiet hours + hourly budget decide the RINGING, never the recording:
  // a sentence is always stored, so the parent finds it in the morning.
  const urgency: TalkUrgency = meta.signal?.urgency ?? "normal";
  const sinceHour = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  // The budget is per ADULT: a hint that was held back for someone's night must
  // not use up their hour. `pushed_user_ids` records who actually got a ring.
  const { data: recentRows } = await client
    .from("agent_notifications")
    .select("metadata, created_at")
    .eq("family_id", familyId)
    .gte("created_at", sinceHour)
    .contains("metadata", { source: KID_MESSAGE_SOURCE })
    .limit(500);
  const pushesByUser = new Map<string, number>();
  for (const row of ((recentRows ?? []) as Array<{ metadata: Record<string, unknown> | null }>)) {
    const ids = row.metadata?.["pushed_user_ids"];
    if (!Array.isArray(ids)) continue;
    for (const id of ids) {
      if (typeof id !== "string") continue;
      pushesByUser.set(id, (pushesByUser.get(id) ?? 0) + 1);
    }
  }

  const { data: roles } = await client
    .from("user_roles")
    .select("user_id, role")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .in("role", ["admin", "caregiver"]);
  const recipients = ((roles ?? []) as Array<{ user_id: string }>).map((r) => r.user_id);

  // Quiet hours live per caregiver — each adult keeps their own night.
  const { data: profiles } = await client
    .from("caregiver_profiles")
    .select("user_id, quiet_hours_start, quiet_hours_end")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .eq("is_active", true);
  const quietBy = new Map<string, { start: number | null; end: number | null }>();
  for (const row of ((profiles ?? []) as Array<{
    user_id: string | null;
    quiet_hours_start: string | null;
    quiet_hours_end: string | null;
  }>)) {
    if (!row.user_id) continue;
    quietBy.set(row.user_id, {
      start: parseClockMinute(row.quiet_hours_start),
      end: parseClockMinute(row.quiet_hours_end),
    });
  }

  const minuteOfDay = berlinMinutesOfDay();
  const decisions = recipients.map((userId) => {
    const quiet = quietBy.get(userId) ?? { start: null, end: null };
    return {
      userId,
      decision: decideTalkDelivery({
        urgency,
        minuteOfDay,
        quietStartMinute: quiet.start,
        quietEndMinute: quiet.end,
        pushesLastHour: pushesByUser.get(userId) ?? 0,
      }),
    };
  });
  const pushed = decisions.filter((entry) => entry.decision.push);

  /**
   * The child books its own energy — instantly, without a parent in the loop.
   * The decision happens HERE (not in the browser) so two devices tapping the
   * same sentence cannot book it twice, and so the 30-minute/3-per-hour guards
   * hold across the whole family.
   */
  const talkHistory = ((recentRows ?? []) as Array<{
    metadata: Record<string, unknown> | null;
    created_at: string;
  }>)
    .filter(
      (row) =>
        typeof row.metadata?.["energy_booked_points"] === "number" &&
        !row.metadata?.["energy_undone_at"],
    )
    .map((row) => ({
      phraseId:
        typeof row.metadata?.["phrase_id"] === "string"
          ? (row.metadata["phrase_id"] as string)
          : null,
      at: row.created_at,
    }));
  const booking = decideTalkEnergyBooking({
    hint: meta.signal?.energyHint ?? null,
    phraseId: meta.signal?.phraseId ?? null,
    history: talkHistory,
    now: new Date(),
  });

  const { error } = await client.from("agent_notifications").insert({
    family_id: familyId,
    channel: "web",
    urgency: urgency === "urgent" ? "high" : "medium",
    title,
    body,
    deeplink: "/admin/live",
    dedupe_key: dedupeKey,
    status: "queued",
    metadata: {
      source: KID_MESSAGE_SOURCE,
      kind: meta.kind,
      label: meta.label,
      /* The live plan is the day's protocol: a sentence belongs to the card
         that was open while the child spoke, not to a clock time. */
      ...(meta.plannedDayItemId
        ? {
            planned_day_item_id: meta.plannedDayItemId,
            spoken_during_activity: meta.duringActivity !== false,
          }
        : {}),
      ...(meta.voiceClipKey ? { voice_clip_key: meta.voiceClipKey } : {}),
      ...(meta.voiceClipKeys?.length ? { voice_clip_keys: meta.voiceClipKeys } : {}),
      voice_text: sentence,
      ...(meta.voiceLocale ? { voice_locale: meta.voiceLocale } : {}),
      push_sent: pushed.length > 0,
      pushed_user_ids: pushed.map((entry) => entry.userId),
      push_reason: decisions[0]?.decision.reason ?? "ok",
      push_held_back: decisions.length - pushed.length,
      ...(meta.signal
        ? {
            phrase_id: meta.signal.phraseId,
            area: meta.signal.area,
            talk_urgency: meta.signal.urgency,
            energy_hint: meta.signal.energyHint,
            client_event_id: meta.eventId ?? null,
            ...(booking.status === "booked"
              ? {
                  energy_booked_points: booking.points,
                  energy_booked_at: new Date().toISOString(),
                }
              : booking.status === "throttled"
                ? { energy_throttled_reason: booking.reason }
                : {}),
          }
        : {}),
    },
  });
  if (error) console.error("[voice] talker-notification-failed", error.message);

  let reached = 0;
  for (const entry of pushed) {
    try {
      const res = await pushToUser(familyId, entry.userId, {
        excludeEndpoints: meta.excludePushEndpoint ? [meta.excludePushEndpoint] : [],
      });
      reached += res.sent;
    } catch (err) {
      console.error("[voice] talker-push-failed", err instanceof Error ? err.message : err);
    }
  }
  return reached;
}



/**
 * Ensure the small, fixed set of modular carrier clips ("Jetzt", "Danach",
 * "ist fertig.", "Ich möchte", …) exists once per family and locale.
 * Shared infrastructure: 0 fish charged, idempotent via `ensureClips`.
 */
async function ensureCarrierClips(familyId: string, locale: VoiceLocale): Promise<void> {
  const specs = modularCarrierSpecs(locale);
  if (specs.length === 0) return;
  const requests: ClipRequest[] = specs.map((s) => ({
    kind: s.kind,
    speaker: s.speaker,
    text: s.text,
    isCarrierPrefix: s.isPrefix,
  }));
  await ensureClips(familyId, locale, requests, { chargeUnits: 0 });
}

/**
 * recordConceptVoice — produce the spoken lines for ONE activity right after a
 * parent saved it, so the Kid View is never silent on a fresh activity.
 *
 * Deliberately best-effort: a failing TTS call must never fail the save. The
 * `voice_state` column carries the outcome to the plan tab ("ready" / "stale" /
 * "missing"), which is what the parent actually sees — and `reason` carries the
 * WHY back to the caller, so a silent activity is explainable instead of a
 * mystery.
 *
 * `force`: the founder curating STANDARD content produces clips that travel to
 * every family, so their own Kid-View voice switch must not decide whether the
 * standard vocabulary gets a voice at all.
 */
export async function recordConceptVoice(
  familyId: string,
  conceptId: string,
  label: string,
  opts: { force?: boolean; locales?: VoiceLocale[]; conceptKey?: string | null; overwrite?: boolean } = {},
): Promise<{
  state: "ready" | "stale" | "missing";
  reason?: "no-spoken-text" | "voice-disabled" | "sandbox-blocked" | "tts-failed" | "translation-missing";
  message?: string;
}> {
  const spoken = normalizeSpokenText(label);
  if (!spoken) return { state: "missing", reason: "no-spoken-text" };
  if (isSandboxBlocked(familyId, "ai-spend")) {
    return { state: "missing", reason: "sandbox-blocked" };
  }
  if (!opts.force) {
    const settings = await readVoiceSettings(familyId);
    if (!settings.voiceEnabled) return { state: "missing", reason: "voice-disabled" };
  }
  const targetLocales =
    opts.locales && opts.locales.length > 0
      ? opts.locales
      : defaultVoiceLocalesFor({ isStandardOrDemo: Boolean(opts.force) });

  let conceptKey = opts.conceptKey ?? null;
  if (!conceptKey && targetLocales.some((l) => l !== PRIMARY_VOICE_LOCALE)) {
    const { data: cRow } = await db()
      .from("activity_concepts")
      .select("concept_key")
      .eq("id", conceptId)
      .maybeSingle();
    conceptKey = typeof cRow?.concept_key === "string" ? cRow.concept_key : null;
  }

  let lastMessage = "";
  for (let attempt = 1; attempt <= VOICE_RECORD_MAX_ATTEMPTS; attempt += 1) {
    try {
      let recordedAny = false;
      for (const locale of targetLocales) {
        let textForLocale = spoken;
        if (locale !== PRIMARY_VOICE_LOCALE) {
          const translated = conceptKey
            ? await resolveConceptTranslation(familyId, conceptKey, locale)
            : null;
          const gate = canRecordVoiceInLocale({ locale, hasTranslation: Boolean(translated) });
          if (!gate.allowed) {
            if (targetLocales.length === 1) {
              return { state: "missing", reason: "translation-missing" };
            }
            continue;
          }
          textForLocale = translated!;
        }
        await ensureCarrierClips(familyId, locale);
        const cleanLabel = normalizeSpokenText(textForLocale).replace(/[.!?]+$/g, "").trim();
        if (cleanLabel) {
          const requests: ClipRequest[] = [
            { kind: "custom", speaker: "bear", text: cleanLabel },
            { kind: "custom", speaker: "child", text: cleanLabel },
          ];
          const wantSentence = buildSentence("want", cleanLabel, locale);
          if (wantSentence) {
            requests.push({ kind: "want", speaker: "child", text: wantSentence });
          }
          await ensureClips(familyId, locale, requests, {
            chargeUnits: 1,
            conceptId,
            ...(opts.overwrite ? { overwrite: true } : {}),
          });
        }
        recordedAny = true;
      }
      if (recordedAny && targetLocales.includes(PRIMARY_VOICE_LOCALE)) {
        await db()
          .from("activity_concepts")
          .update({ voice_state: nextVoiceState({ label: spoken, voiceLabel: spoken }), voice_label: spoken })
          .eq("id", conceptId)
          .eq("family_id", familyId);
      }
      return { state: "ready" };
    } catch (err) {
      lastMessage = err instanceof Error ? err.message : String(err);
      console.error("[recordConceptVoice] attempt-failed", {
        familyId,
        conceptId,
        attempt,
        message: lastMessage,
      });
      if (shouldRetryVoiceRecording(attempt)) {
        await new Promise((resolve) => setTimeout(resolve, VOICE_RECORD_RETRY_DELAY_MS));
        continue;
      }
    }
  }
  // Definitive failure: park it on "missing" so the parent sees a repairable row.
  try {
    await db()
      .from("activity_concepts")
      .update({ voice_state: voiceRecordFailureState() })
      .eq("id", conceptId)
      .eq("family_id", familyId);
  } catch {
    // The returned reason already explains the failure.
  }
  return { state: voiceRecordFailureState(), reason: "tts-failed", message: lastMessage };
}



/**
 * speakTalkPhrase — the talker: the child taps a fixed phrase, it is spoken in
 * their own voice and lands as a message with every parent.
 *
 * Only wordings the closed talker kit owns are accepted, so no free text can
 * ever be produced through this door.
 */
export async function speakTalkPhrase(
  accessToken: string,
  input: {
    phraseId: TalkPhraseId;
    locale: VoiceLocale;
    excludePushEndpoint?: string | null;
    eventId: string;
    /** The card that was open on the child's screen while it spoke. */
    plannedDayItemId?: string | null;
  },
): Promise<{ clip: VoiceClip | null; notified: number; text: string | null }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const { isTalkCustomSlotKey } = await import("@elija-os/core/talk/talkSymbols");
  const { parseTalkDynamicSlotKey, talkDynamicSentence } = await import(
    "@elija-os/core/talk/talkDynamic"
  );
  /* An own sentence has no shipped wording: the stored one IS the sentence, and
     the wording table is the gate — an unknown place produces nothing. */
  const isCustom = isTalkCustomSlotKey(input.phraseId);
  /* A family-fed place (food, people, theme) has no shipped sentence either.
     Its default sentence is built from the name the FAMILY gave the item, read
     here on the server — never from text the client sent. */
  const dynamic = parseTalkDynamicSlotKey(input.phraseId);
  let dynamicFallback = "";
  if (!isCustom && dynamic) {
    const { getTalkDynamicTiles } = await import("./talkDynamic.server");
    const tiles = await getTalkDynamicTiles(accessToken, { applyPrefs: false });
    const tile = tiles[dynamic.area].find((row) => row.slotKey === input.phraseId);
    if (!tile) return { clip: null, notified: 0, text: null };
    dynamicFallback = talkDynamicSentence(dynamic.area, tile.label, locale);
  }
  const focusText = isCustom || dynamic ? null : focusPhraseText(input.phraseId, locale);
  const fallback = isCustom ? "" : dynamic ? dynamicFallback : (talkPhraseText(input.phraseId, locale) ?? focusText);
  if (!isCustom && !dynamic && !fallback) return { clip: null, notified: 0, text: null };
  const phrase = isCustom || dynamic ? null : talkPhrase(input.phraseId);
  if (!isCustom && !dynamic && !phrase && !focusText) return { clip: null, notified: 0, text: null };
  // The family's own formulation of this place wins over the shipped sentence.
  let text = resolveTalkWording(await loadTalkWordingRows(admin.familyId), {
    familyId: admin.familyId,
    phraseId: input.phraseId,
    locale,
    fallback: fallback ?? "",
  });
  if (!text) return { clip: null, notified: 0, text: null };
  // A food wording like "Wasser trinken" is still said as a full sentence.
  if (dynamic?.area === "food" && !/^(ich|i)\b/i.test(text.trim())) text = talkDynamicSentence("food", text, locale);


  // The child's own button: the family may replace the wording (not every child
  // has a mum and a dad). The stored sentence is authoritative — never a text
  // sent by the client — and it is only ever spoken, never interpreted.
  if (input.phraseId === "people.wantParent") {
    const { resolveParentButton } = await import("@elija-os/core/talk/parentButton");
    const { data: settingsRow } = await db()
      .from("family_settings")
      .select("kid_parent_button_enabled, kid_parent_button_text")
      .eq("family_id", admin.familyId)
      .maybeSingle();
    const row = (settingsRow ?? {}) as {
      kid_parent_button_enabled?: boolean | null;
      kid_parent_button_text?: string | null;
    };
    const resolved = resolveParentButton(
      {
        enabled: row.kid_parent_button_enabled !== false,
        text: row.kid_parent_button_text ?? null,
        icon: null,
      },
      locale,
    );
    if (!resolved.enabled) return { clip: null, notified: 0, text: null };
    text = resolved.spokenText;
  }

  const settings = await readVoiceSettings(admin.familyId);
  let clip: VoiceClip | null = null;
  if (settings.childTalker) {
    // Best-effort: a missing clip keeps the talker silent, never mute.
    try {
      const produced = await ensureClips(
        admin.familyId,
        locale,
        [{ kind: "custom", speaker: TALK_SPEAKER, text }],
        { chargeUnits: 1 },
      );
      clip = produced[0] ?? null;
    } catch (err) {
      console.error("[voice] talk-clip-failed", err instanceof Error ? err.message : err);
    }
  }

  /* Own sentences carry the area they were created in, so a parent hint keeps
     its meaning ("Mein Körper" stays a body signal). */
  let area: TalkAreaId | null = phrase?.area ?? (dynamic?.area as TalkAreaId | undefined) ?? null;
  if (!area && isCustom) {
    const { loadTalkCustomPhrases } = await import("./talkPrefs.server");
    const rows = await loadTalkCustomPhrases(admin.familyId);
    const found = rows.find((row) => row.slotKey === input.phraseId)?.areaId;
    area = (found as TalkAreaId | undefined) ?? "topic";
  }

  /* How much this sentence books: the family's own setting wins over the
     shipped default, and `0` is an explicit "books nothing". */
  const baseSignal = talkSignalFor(input.phraseId, area ?? "topic");
  const { resolveSlotPrefs, resolveTalkEnergyPoints } = await import(
    "@elija-os/core/talk/talkSlotPrefs"
  );
  const { loadTalkSlotPrefRows } = await import("./talkPrefs.server");
  const prefs = resolveSlotPrefs(await loadTalkSlotPrefRows(admin.familyId), admin.familyId);
  const points = resolveTalkEnergyPoints(
    prefs,
    input.phraseId,
    baseSignal.energyHint?.delta ?? 0,
  );
  const signal: typeof baseSignal = {
    ...baseSignal,
    energyHint:
      points === 0
        ? null
        : {
            delta: points,
            reasonKey:
              baseSignal.energyHint?.reasonKey ??
              (points > 0 ? "talk.energyHint.good" : "talk.energyHint.reduce"),
          },
  };

  const notified = await notifyParents(admin.familyId, text, {
    kind: `talk:${input.phraseId}`,
    label: input.phraseId,
    excludePushEndpoint: input.excludePushEndpoint ?? null,
    eventId: input.eventId,
    plannedDayItemId: input.plannedDayItemId ?? null,
    signal,
    voiceClipKey: clip?.phraseKey ?? null,
    voiceLocale: locale,
  });

  return { clip, notified, text };
}

/**
 * ensureTalkClips — produce the whole talker pack up front (parent side), so
 * the child's first tap is instant and works offline.
 */
export async function ensureTalkClips(
  accessToken: string,
  input: { locale: VoiceLocale },
): Promise<{ clips: VoiceClip[] }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  // The public demo may not spend AI credits. Pre-producing the pack is a
  // convenience, not the feature: staying silent keeps the demo usable instead
  // of throwing a red error at a visitor who only opened the talker.
  const { assertSandboxAllowed, SandboxBlockedError } = await import("./demoSandbox.server");
  try {
    assertSandboxAllowed(admin.familyId, "ai-spend");
  } catch (err) {
    if (err instanceof SandboxBlockedError) return { clips: [] };
    throw err;
  }



  const texts = await talkTextsForFamily(admin.familyId, locale);
  const requests: ClipRequest[] = texts.map((entry) => ({
    kind: "custom" as const,
    speaker: entry.speaker,
    text: entry.text,
  }));
  const clips = await ensureClips(admin.familyId, locale, requests, { chargeUnits: 1 });
  return { clips };
}

/**
 * getTalkVoiceStatus — which talker sentences already HAVE a stored clip.
 *
 * Read-only: it never synthesises and never spends fish, so the parent
 * workbench can show a truthful "voice ready" state per place on every open.
 */
/**
 * Every talker sentence the parents can see, with the sentence that is actually
 * spoken: the fixed pack (with the family's own wordings), the family-fed tiles
 * (food, people, topic) and the family's own sentences. One list, so "is there
 * a recording?" and "record this one" can never disagree.
 */
type TalkSentence = {
  slotKey: string;
  kind: "fixed" | "dynamic" | "custom";
  /** Who says it — must match production, or the clip key would not line up. */
  speaker: VoiceSpeaker;

  text: string;
};

async function talkSentenceList(
  accessToken: string,
  familyId: string,
  locale: VoiceLocale,
): Promise<TalkSentence[]> {
  const out: TalkSentence[] = [];
  const texts = await talkTextsForFamily(familyId, locale);
  for (const entry of texts) {
    out.push({
      slotKey: entry.id as string,
      kind: "fixed",
      speaker: entry.speaker as VoiceSpeaker,
      text: entry.text,
    });
  }
  /* An own sentence has no shipped wording — the stored formulation IS it. */
  const { loadTalkCustomPhrases } = await import("./talkPrefs.server");
  const [custom, wordingRows] = await Promise.all([
    loadTalkCustomPhrases(familyId),
    loadTalkWordingRows(familyId),
  ]);
  const wordings = activeTalkWordings(wordingRows, familyId, locale);

  /* A family-fed place says EXACTLY what the talker says: the family's own
     formulation first, else the area's default sentence ("Ich möchte über X
     sprechen." for a theme). Anything else would record the wrong sentence and
     report a voice as ready that the child never speaks. */
  const { resolveTalkDynamicSentence } = await import("@elija-os/core/talk/talkDynamic");
  // Every family tile, hidden ones included: parents may record any sentence.
  const tiles = await getTalkDynamicTiles(accessToken, { applyPrefs: false });
  for (const tile of Object.values(tiles).flat()) {
    const text = resolveTalkDynamicSentence(wordings, tile.slotKey, tile.label, locale);
    if (text) out.push({ slotKey: tile.slotKey, kind: "dynamic", speaker: TALK_SPEAKER, text });
  }

  for (const phrase of custom) {
    const text = wordings.get(phrase.slotKey) ?? null;
    if (text) out.push({ slotKey: phrase.slotKey, kind: "custom", speaker: TALK_SPEAKER, text });
  }
  return out;
}


export async function getTalkVoiceStatus(
  accessToken: string,
  input: { locale: VoiceLocale },
): Promise<{
  fixed: Record<string, "ready" | "missing">;
  dynamic: Record<string, "ready" | "missing">;
  custom: Record<string, "ready" | "missing">;
  total: number;
}> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const settings = await readVoiceSettings(admin.familyId);

  const list = await talkSentenceList(accessToken, admin.familyId, locale);
  const wanted = list.map((entry) => ({
    ...entry,
    key: clipKey(
      identityFor({ kind: "custom", speaker: entry.speaker, text: entry.text }, locale, settings),
    ),
  }));


  const { data: rows } = await db()
    .from("voice_clips")
    .select("phrase_key")
    .eq("family_id", admin.familyId)
    .in(
      "phrase_key",
      wanted.map((entry) => entry.key),
    );
  const stored = new Set(
    ((rows ?? []) as Array<{ phrase_key: string }>).map((row) => row.phrase_key),
  );
  const pick = (kind: "fixed" | "dynamic" | "custom") =>
    Object.fromEntries(
      wanted
        .filter((entry) => entry.kind === kind)
        .map((entry) => [entry.slotKey, stored.has(entry.key) ? "ready" : "missing"] as const),
    ) as Record<string, "ready" | "missing">;

  return {
    fixed: pick("fixed"),
    dynamic: pick("dynamic"),
    custom: pick("custom"),
    total: wanted.length,
  };
}

/**
 * Record exactly ONE talker sentence — the action behind "Aufnehmen" and
 * "Neu aufnehmen" in the workbench. Unknown places produce nothing, and the
 * public demo may never spend voice credits.
 */
export async function recordTalkSentence(
  accessToken: string,
  input: { slotKey: string; locale: VoiceLocale },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const { assertSandboxAllowed } = await import("./demoSandbox.server");
  assertSandboxAllowed(admin.familyId, "ai-spend");
  const list = await talkSentenceList(accessToken, admin.familyId, locale);
  const found = list.find((entry) => entry.slotKey === input.slotKey) ?? null;
  if (!found) throw new Error("talk-sentence-unknown");
  // The speaker is part of the clip's identity — recording it with a different
  // voice than the status looks for would keep the sentence forever "missing".
  await ensureClips(
    admin.familyId,
    locale,
    [{ kind: "custom" as const, speaker: found.speaker, text: found.text }],
    { chargeUnits: 1 },
  );

  return getTalkVoiceStatus(accessToken, { locale });
}


/** Resolve the closed phrase kit with the family's own formulations. */
async function talkTextsForFamily(familyId: string, locale: VoiceLocale) {
  const wordings = activeTalkWordings(await loadTalkWordingRows(familyId), familyId, locale);
  const focus = Object.entries(FOCUS_PHRASES).map(([id, p]) => ({
    id: id as TalkPhraseId,
    text: locale === "en" ? p.en : p.de,
    speaker: TALK_SPEAKER,
  }));
  const texts = [...allTalkTexts(locale), ...focus].map((entry) => ({
    ...entry,
    text: wordings.get(entry.id as string) ?? entry.text,
  }));
  const parentIndex = texts.findIndex((entry) => entry.id === "people.wantParent");
  if (parentIndex < 0) return texts;



  const { resolveParentButton } = await import("@elija-os/core/talk/parentButton");
  const { data } = await db()
    .from("family_settings")
    .select("kid_parent_button_enabled, kid_parent_button_text")
    .eq("family_id", familyId)
    .maybeSingle();
  const resolved = resolveParentButton(
    {
      enabled: data?.kid_parent_button_enabled !== false,
      text: data?.kid_parent_button_text ?? null,
      icon: null,
    },
    locale,
  );
  if (!resolved.enabled) return texts.filter((entry) => entry.id !== "people.wantParent");
  texts[parentIndex] = { ...texts[parentIndex], text: resolved.spokenText };
  return texts;
}

/**
 * One repair action for everything the parents can see: the fixed pack, the
 * family-fed tiles AND the family's own sentences. Nothing may stay silent just
 * because it was added by hand.
 */
export async function repairTalkVoice(
  accessToken: string,
  input: { locale: VoiceLocale },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const { assertSandboxAllowed } = await import("./demoSandbox.server");
  assertSandboxAllowed(admin.familyId, "ai-spend");

  const list = await talkSentenceList(accessToken, admin.familyId, locale);
  const requests: ClipRequest[] = list.map((entry) => ({
    kind: "custom" as const,
    speaker: entry.speaker,
    text: entry.text,
  }));

  if (requests.length > 0) {
    await ensureClips(admin.familyId, locale, requests, { chargeUnits: 1 });
  }
  return getTalkVoiceStatus(accessToken, { locale });
}



/* ------------------------------------------------------------------ */
/* One talker sentence — used when a family rewords a place            */
/* ------------------------------------------------------------------ */

/**
 * Is there already a stored recording for exactly this sentence? Read-only, so
 * an earlier wording can be replayed and reused without spending anything.
 */
export async function lookupTalkSentenceClip(
  familyId: string,
  locale: VoiceLocale,
  text: string,
): Promise<string | null> {
  const spoken = normalizeSpokenText(text);
  if (!spoken) return null;
  const settings = await readVoiceSettings(familyId);
  const key = clipKey(
    identityFor({ kind: "custom", speaker: TALK_SPEAKER, text: spoken }, locale, settings),
  );
  const { data } = await db()
    .from("voice_clips")
    .select("storage_path")
    .eq("family_id", familyId)
    .eq("phrase_key", key)
    .maybeSingle();
  const path = (data?.storage_path as string | null) ?? null;
  return path ? await signed(path) : null;
}

/** Record one talker sentence (a family's own formulation). */
export async function ensureTalkSentenceClip(
  familyId: string,
  locale: VoiceLocale,
  text: string,
): Promise<VoiceClip | null> {
  const spoken = normalizeSpokenText(text);
  if (!spoken) return null;
  // Never let a public-demo visitor spend voice credits.
  const { assertSandboxAllowed } = await import("./demoSandbox.server");
  assertSandboxAllowed(familyId, "ai-spend");
  const produced = await ensureClips(
    familyId,
    locale,
    [{ kind: "custom", speaker: TALK_SPEAKER, text: spoken }],
    { chargeUnits: 1 },
  );
  return produced[0] ?? null;
}

/**
 * Produces (once, cached) the child's own sentence without telling anyone —
 * used by the eating/medicine question, where the log pill is the record.
 */
export async function ensureChildSentence(
  accessToken: string,
  input: {
    kind: "ate" | "notAte" | "drank" | "notDrank" | "tookMedicine" | "notTookMedicine" | "want";
    label: string;
    locale: VoiceLocale;
  },
): Promise<{ clip: VoiceClip | null; clips: VoiceClip[] }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const settings = await readVoiceSettings(admin.familyId);
  if (!settings.childTalker) return { clip: null, clips: [] };
  const text = buildSentence(input.kind, input.label, locale);
  if (!text) return { clip: null, clips: [] };
  try {
    const clips = await childSentenceClips(admin.familyId, { kind: input.kind, label: input.label, locale }, settings);
    return { clip: clips.length === 1 ? clips[0] ?? null : null, clips };
  } catch (err) {
    console.error("[voice] child-sentence-clip-failed", err instanceof Error ? err.message : err);
    return { clip: null, clips: [] };
  }
}

/** Promise lines ("Schwimmbad ist am Mittwoch …") as real recorded voice: iOS mutes the device voice on the silent switch. Free, cached. */
const PROMISE_LINE = /^[\p{L}\p{N}\s.,!?'’:\-–()]{1,220}$/u;
export async function ensurePromiseLine(
  accessToken: string,
  input: { text: string; speaker: "bear" | "child"; locale: VoiceLocale },
): Promise<{ url: string | null }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const text = normalizeSpokenText(input.text);
  if (!text || !PROMISE_LINE.test(text)) return { url: null };
  try {
    const produced = await ensureClips(admin.familyId, locale, [{ kind: "custom", speaker: input.speaker, text } as unknown as ClipRequest], { chargeUnits: 0 });
    return { url: produced[0]?.url ?? null };
  } catch (err) {
    console.error("[voice] promise-line-failed", err instanceof Error ? err.message : err);
    return { url: null };
  }
}

/**
 * recordPromiseChat — a promised wish asked again lands in the parent chat:
 * the child's joy sentence (left, kid_talker) and the bear's answer (right,
 * parent_talker, already marked played so no Kid View speaks it twice).
 * Display only — never touches the plan, energy or the promise itself.
 */
export async function recordPromiseChat(
  accessToken: string,
  input: { joyText: string; bearText: string; promiseId: string; label: string; plannedDayItemId?: string | null; eventId: string },
): Promise<{ ok: boolean }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const joy = normalizeSpokenText(input.joyText);
  const bear = normalizeSpokenText(input.bearText);
  if (!joy || !bear || !PROMISE_LINE.test(joy) || !PROMISE_LINE.test(bear)) return { ok: false };
  const client = db();
  const { data: promise } = await (client as any).from("wish_promises").select("id").eq("id", input.promiseId).eq("family_id", admin.familyId).maybeSingle();
  if (!promise) return { ok: false };
  const dedupe = `kid_talker:promise:${input.eventId}`;
  const { data: existing } = await client.from("agent_notifications").select("id").eq("family_id", admin.familyId).eq("dedupe_key", dedupe).maybeSingle();
  if (existing?.id) return { ok: true };
  const name = await childDisplayName(admin.familyId);
  const anchor = input.plannedDayItemId ? { planned_day_item_id: input.plannedDayItemId, spoken_during_activity: true } : {};
  const now = Date.now();
  const { error } = await client.from("agent_notifications").insert([
    {
      family_id: admin.familyId, channel: "web", urgency: "low", title: name, body: `„${joy}“`,
      deeplink: "/admin/live", dedupe_key: dedupe, status: "sent", created_at: new Date(now).toISOString(),
      metadata: { source: KID_MESSAGE_SOURCE, kind: "promise_joy", label: input.label, promise_id: input.promiseId, ...anchor },
    },
    {
      family_id: admin.familyId, channel: "web", urgency: "low", title: "parent_talker", body: bear,
      dedupe_key: `${dedupe}:bear`, status: "sent", sent_at: new Date(now + 1).toISOString(), created_at: new Date(now + 1).toISOString(),
      metadata: { source: "parent_talker", kind: "bear_promise", label: input.label, promise_id: input.promiseId, played_at: new Date(now + 1).toISOString(), ...anchor },
    },
  ] as never);
  if (error) console.error("[voice] promise-chat-failed", error.message);
  return { ok: !error };
}

/* ------------------------------------------------------------------ */
/* Voice Cockpit — transparent overview, preview & multilingual gate  */
/* ------------------------------------------------------------------ */

async function resolveConceptTranslation(
  familyId: string,
  conceptKey: string,
  locale: VoiceLocale,
): Promise<string | null> {
  const { data } = await db()
    .from("content_translations")
    .select("text, family_id")
    .eq("entity_type", "activity_concept")
    .eq("entity_id", conceptKey)
    .eq("field", "label")
    .eq("locale", locale)
    .or(`family_id.is.null,family_id.eq.${familyId}`);
  const rows = (data ?? []) as Array<{ text?: string | null; family_id?: string | null }>;
  const fam = rows.find((r) => r.family_id === familyId && r.text?.trim());
  if (fam?.text?.trim()) return normalizeSpokenText(fam.text);
  const canon = rows.find((r) => r.family_id === null && r.text?.trim());
  return canon?.text?.trim() ? normalizeSpokenText(canon.text) : null;
}

export type VoiceCockpitItem = {
  conceptId: string;
  conceptKey: string;
  label: string;
  spokenLabel: string | null;
  status: "ready" | "missing" | "translation_missing";
  previewUrl: string | null;
};

export type VoiceCockpitData = {
  locale: VoiceLocale;
  scope: "family" | "standard";
  isFounder: boolean;
  voiceEnabled: boolean;
  childVoiceMode: "preset" | "cloned";
  counts: { total: number; ready: number; missing: number; translationMissing: number };
  items: VoiceCockpitItem[];
};

export async function getVoiceCockpitData(
  accessToken: string,
  input: { locale: VoiceLocale; scope?: "family" | "standard" },
): Promise<VoiceCockpitData> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const isFounder = Boolean((admin as { isFounder?: boolean }).isFounder);
  const scope: "family" | "standard" = input.scope === "standard" && isFounder ? "standard" : "family";
  const settings = await readVoiceSettings(admin.familyId);
  const client = db();
  if ((settings.voiceEnabled || settings.childTalker) && !isSandboxBlocked(admin.familyId, "ai-spend")) {
    await ensureCarrierClips(admin.familyId, locale).catch(() => {});
  }

  const { data: conceptsRaw } = await fetchAllRows((from, to) =>
    client
      .from("activity_concepts")
      .select("id, concept_key, label")
      .eq("family_id", admin.familyId)
      .is("deleted_at", null)
      .is("parent_concept_id", null)
      .order("label", { ascending: true })
      .range(from, to),
  );
  let concepts = (conceptsRaw ?? []) as Array<{ id: string; concept_key: string; label: string }>;
  if (scope === "standard" && concepts.length > 0) {
    const { data: regRaw } = await fetchAllRows((from, to) =>
      client
        .from("concept_registry")
        .select("concept_key")
        .eq("is_canonical", true)
        .is("retired_at", null)
        .order("concept_key", { ascending: true })
        .range(from, to),
    );
    const canonicalKeys = new Set(
      ((regRaw ?? []) as Array<{ concept_key: string }>).map((r) => r.concept_key),
    );
    concepts = filterCanonicalConcepts(concepts, canonicalKeys);
  }

  const translationByKey = new Map<string, string>();
  if (locale !== PRIMARY_VOICE_LOCALE && concepts.length > 0) {
    const { data: tRowsRaw } = await fetchAllRows((from, to) =>
      client
        .from("content_translations")
        .select("entity_id, text, family_id")
        .eq("entity_type", "activity_concept")
        .eq("field", "label")
        .eq("locale", locale)
        .or(`family_id.is.null,family_id.eq.${admin.familyId}`)
        .order("id", { ascending: true })
        .range(from, to),
    );
    const tRows = (tRowsRaw ?? []) as Array<{ entity_id: string; text: string | null; family_id: string | null }>;
    for (const r of tRows) {
      if (!r.text?.trim()) continue;
      if (r.family_id === admin.familyId || !translationByKey.has(r.entity_id)) {
        translationByKey.set(r.entity_id, normalizeSpokenText(r.text));
      }
    }
  }

  const { data: clipRowsRaw } = await fetchAllRows((from, to) =>
    client
      .from("voice_clips")
      .select("phrase_key, storage_path")
      .eq("family_id", admin.familyId)
      .eq("locale", locale)
      .order("id", { ascending: true })
      .range(from, to),
  );
  const clipRows = (clipRowsRaw ?? []) as Array<{ phrase_key: string; storage_path: string }>;

  const pathByKey = new Map<string, string>(clipRows.map((r) => [r.phrase_key, r.storage_path]));
  const childVoiceId = childVoiceForSettings(locale, settings);
  const bearVoiceId = bearVoiceFor(locale);

  const previewPaths = new Map<string, string>();
  const prelim = concepts.map((c) => {
    const spokenLabel =
      locale === PRIMARY_VOICE_LOCALE
        ? normalizeSpokenText(c.label)
        : translationByKey.get(c.concept_key) ?? null;
    if (!spokenLabel) {
      return { c, spokenLabel: null, status: "translation_missing" as const, previewPath: null };
    }
    const cleanLabel = spokenLabel.replace(/[.!?]+$/g, "").trim();
    const childLabelKey = cleanLabel && childVoiceId
      ? clipKey({ locale, speaker: "child", voiceId: childVoiceId, text: cleanLabel })
      : null;
    const bearLabelKey = cleanLabel
      ? clipKey({ locale, speaker: "bear", voiceId: bearVoiceId, text: cleanLabel })
      : null;
    const wantText = buildSentence("want", spokenLabel, locale);
    const nowText = buildSentence("now", spokenLabel, locale);
    const wantKey = wantText && childVoiceId ? clipKey({ locale, speaker: "child", voiceId: childVoiceId, text: wantText }) : null;
    const nowKey = nowText ? clipKey({ locale, speaker: "bear", voiceId: bearVoiceId, text: nowText }) : null;
    const previewPath = pickCockpitPreviewPath({
      wantPath: wantKey ? pathByKey.get(wantKey) ?? null : null,
      childLabelPath: childLabelKey ? pathByKey.get(childLabelKey) ?? null : null,
      bearLabelPath: bearLabelKey ? pathByKey.get(bearLabelKey) ?? null : null,
      nowPath: nowKey ? pathByKey.get(nowKey) ?? null : null,
    });
    if (previewPath) previewPaths.set(c.id, previewPath);
    return {
      c,
      spokenLabel,
      status: previewPath ? ("ready" as const) : ("missing" as const),
      previewPath,
    };
  });

  const signedByPath = new Map<string, string>();
  const uniquePaths = Array.from(new Set(previewPaths.values()));
  for (let i = 0; i < uniquePaths.length; i += 1000) {
    const { data: urls } = await supabaseAdmin.storage
      .from(VOICE_BUCKET)
      .createSignedUrls(uniquePaths.slice(i, i + 1000), SIGNED_URL_TTL_SECONDS);
    for (const u of urls ?? []) {
      if (u.path && u.signedUrl) signedByPath.set(u.path, u.signedUrl);
    }
  }

  let ready = 0;
  let missing = 0;
  let translationMissing = 0;
  const items: VoiceCockpitItem[] = prelim.map((p) => {
    if (p.status === "ready") ready += 1;
    else if (p.status === "missing") missing += 1;
    else translationMissing += 1;
    return {
      conceptId: p.c.id,
      conceptKey: p.c.concept_key,
      label: p.c.label,
      spokenLabel: p.spokenLabel,
      status: p.status,
      previewUrl: p.previewPath ? signedByPath.get(p.previewPath) ?? null : null,
    };
  });

  return {
    locale,
    scope,
    isFounder,
    voiceEnabled: settings.voiceEnabled,
    childVoiceMode: settings.childVoice.mode,
    counts: { total: items.length, ready, missing, translationMissing },
    items,
  };
}

async function propagateStandardVoiceSafely(conceptKey: string | null, reason: string) {
  try {
    const { propagateStandardContentNow } = await import("./standardDistribution.server");
    const result = await propagateStandardContentNow({ reason, conceptKey });
    if (!result.ok) console.error("[voice-cockpit] propagate warnings", { reason, conceptKey, warnings: result.warnings });
  } catch (err) {
    console.error("[voice-cockpit] propagate failed", { reason, conceptKey, message: err instanceof Error ? err.message : String(err) });
  }
}

export async function recordVoiceCockpitSingle(
  accessToken: string,
  input: { conceptId: string; locale: VoiceLocale; scope?: "family" | "standard" },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data: c } = await db()
    .from("activity_concepts")
    .select("id, concept_key, label")
    .eq("id", input.conceptId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (!c) return { state: "missing" as const, reason: "no-spoken-text" as const };
  const res = await recordConceptVoice(admin.familyId, c.id, c.label, {
    force: true,
    locales: [input.locale],
    conceptKey: c.concept_key,
    overwrite: true,
  });
  if (res.state === "ready" && input.scope === "standard" && (admin as { isFounder?: boolean }).isFounder) {
    await propagateStandardVoiceSafely(c.concept_key ?? null, "voice-cockpit-standard");
  }
  return res;
}

export async function recordVoiceCockpitMissing(
  accessToken: string,
  input: { locale: VoiceLocale; scope?: "family" | "standard"; limit?: number },
): Promise<{ recorded: number; skippedTranslation: number; failed: number }> {
  const data = await getVoiceCockpitData(accessToken, { locale: input.locale, scope: input.scope });
  const admin = await getVerifiedAdminFamily(accessToken);
  const cap = Math.max(1, Math.min(25, input.limit ?? 15));
  let recorded = 0;
  let failed = 0;
  const missingItems = data.items.filter((i) => i.status === "missing").slice(0, cap);
  for (const item of missingItems) {
    const res = await recordConceptVoice(admin.familyId, item.conceptId, item.label, {
      force: true,
      locales: [input.locale],
      conceptKey: item.conceptKey,
    });
    if (res.state === "ready") recorded += 1;
    else failed += 1;
  }
  if (recorded > 0 && input.scope === "standard" && (admin as { isFounder?: boolean }).isFounder) {
    await propagateStandardVoiceSafely(null, "voice-cockpit-standard-batch");
  }
  return { recorded, skippedTranslation: data.counts.translationMissing, failed };
}

export type ActivityVoiceClipPreview = {
  id: string;
  kind: UtteranceKind | "label";
  speaker: VoiceSpeaker;
  text: string;
  url: string | null;
  urls?: string[] | null;
};

export type ActivityVoiceDetails = {
  conceptId: string;
  conceptKey: string;
  label: string;
  spokenLabel: string | null;
  locale: VoiceLocale;
  hasChildVoice: boolean;
  hasBackup: boolean;
  isFounder: boolean;
  fairUse: FairUseStatus;
  clips: ActivityVoiceClipPreview[];
};

async function readReRecordFairUse(familyId: string, isFounder: boolean): Promise<FairUseStatus> {
  const startOfBerlinDayIso = new Date(Date.now() - berlinMinutesOfDay(new Date()) * 60_000).toISOString();
  const { count } = await db()
    .from("voice_events")
    .select("id", { count: "exact", head: true })
    .eq("family_id", familyId)
    .eq("kind", "manual_rerecord")
    .gte("occurred_at", startOfBerlinDayIso);
  return evaluateReRecordFairUse({ familyId, isFounder, usedToday: count ?? 0 });
}

export async function getActivityVoiceDetails(
  accessToken: string,
  input: { conceptId: string; locale: VoiceLocale },
): Promise<ActivityVoiceDetails | null> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const isFounder = Boolean((admin as { isFounder?: boolean }).isFounder);
  const settings = await readVoiceSettings(admin.familyId);
  const { data: c } = await db()
    .from("activity_concepts")
    .select("id, concept_key, label")
    .eq("id", input.conceptId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (!c) return null;

  const spokenLabel =
    locale === PRIMARY_VOICE_LOCALE
      ? normalizeSpokenText(c.label)
      : await resolveConceptTranslation(admin.familyId, c.concept_key, locale);

  const childVoiceId = childVoiceForSettings(locale, settings);
  const bearVoiceId = bearVoiceFor(locale);
  const cleanLabel = spokenLabel ? spokenLabel.replace(/[.!?]+$/g, "").trim() : "";

  const specs: Array<{ id: string; kind: UtteranceKind | "label"; speaker: VoiceSpeaker; text: string; voiceId: string }> = [];
  let bearLabelFallbackKey: string | null = null;
  if (cleanLabel) {
    for (const tpl of ACTIVITY_SENTENCE_TEMPLATES) {
      const sentence = buildSentence(tpl.kind, cleanLabel, locale);
      const voiceId = tpl.speaker === "child" ? childVoiceId : bearVoiceId;
      if (sentence && voiceId) {
        specs.push({ id: `${tpl.id}:${tpl.speaker}`, kind: tpl.kind, speaker: tpl.speaker, text: sentence, voiceId });
      }
    }
    if (bearVoiceId) {
      bearLabelFallbackKey = clipKey({ locale, speaker: "bear", voiceId: bearVoiceId, text: cleanLabel });
    }
  }

  const keys = specs.map((s) => clipKey({ locale, speaker: s.speaker, voiceId: s.voiceId, text: s.text }));
  const lookupKeys = bearLabelFallbackKey ? [...keys, bearLabelFallbackKey] : keys;
  const pathByKey = new Map<string, string>();
  if (lookupKeys.length > 0) {
    const { data: rows } = await db()
      .from("voice_clips")
      .select("phrase_key, storage_path")
      .eq("family_id", admin.familyId)
      .in("phrase_key", lookupKeys);
    for (const r of (rows ?? []) as Array<{ phrase_key: string; storage_path: string }>) {
      pathByKey.set(r.phrase_key, r.storage_path);
    }
  }

  const clips: ActivityVoiceClipPreview[] = [];
  let hasBackup = false;
  for (const s of specs) {
    const key = clipKey({ locale, speaker: s.speaker, voiceId: s.voiceId, text: s.text });
    const directPath = pathByKey.get(key);
    const path = directPath ?? (s.speaker === "bear" && bearLabelFallbackKey ? pathByKey.get(bearLabelFallbackKey) : undefined);
    if (path && !hasBackup) {
      const backupUrl = await signed(backupPathForClip(path));
      if (backupUrl) hasBackup = true;
    }
    let url = path ? await signed(path) : null;
    let urls: string[] | null = null;
    if (!url && s.speaker === "child" && s.kind !== "label" && cleanLabel) {
      const fallbackClips = await existingChildSentenceClips(
        admin.familyId,
        { text: s.text, kind: s.kind, label: cleanLabel, locale },
        settings,
      );
      if (fallbackClips && fallbackClips.length > 0) {
        const signedFallback = fallbackClips.map((clip) => clip.url).filter((u): u is string => Boolean(u));
        if (signedFallback.length > 0 && signedFallback.length === fallbackClips.length) {
          url = signedFallback[0] ?? null;
          urls = signedFallback;
        }
      }
    }
    clips.push({
      id: s.id,
      kind: s.kind,
      speaker: s.speaker,
      text: s.text,
      url,
      ...(urls ? { urls } : {}),
    });
  }

  const fairUse = await readReRecordFairUse(admin.familyId, isFounder);
  return {
    conceptId: c.id,
    conceptKey: c.concept_key,
    label: c.label,
    spokenLabel,
    locale,
    hasChildVoice: Boolean(childVoiceId),
    hasBackup,
    isFounder,
    fairUse,
    clips,
  };
}

async function backupExistingClipsBeforeOverwrite(
  familyId: string,
  locale: VoiceLocale,
  requests: ClipRequest[],
): Promise<void> {
  const settings = await readVoiceSettings(familyId);
  const keys = requests
    .map((req) => identityFor(req, locale, settings))
    .filter((id) => id.text.length > 0 && id.voiceId.length > 0)
    .map((id) => clipKey(id));
  if (keys.length === 0) return;
  const { data: rows } = await db()
    .from("voice_clips")
    .select("storage_path")
    .eq("family_id", familyId)
    .in("phrase_key", keys);
  const paths = Array.from(new Set(((rows ?? []) as Array<{ storage_path: string }>).map((r) => r.storage_path).filter(Boolean)));
  for (const path of paths) {
    try {
      const { data: blob } = await supabaseAdmin.storage.from(VOICE_BUCKET).download(path);
      if (!blob) continue;
      const buf = new Uint8Array(await blob.arrayBuffer());
      await supabaseAdmin.storage.from(VOICE_BUCKET).upload(backupPathForClip(path), buf, {
        contentType: "audio/mpeg",
        upsert: true,
      });
    } catch {
      // Best-effort backup; never block the parent's re-recording.
    }
  }
}

export async function reRecordActivityVoice(
  accessToken: string,
  input: {
    conceptId: string;
    locale: VoiceLocale;
    scope?: "family" | "standard";
    target?: ReRecordTarget;
    pronunciationOverride?: string | null;
  },
): Promise<
  | { ok: true; details: ActivityVoiceDetails; recordedPhraseKeys: string[] }
  | { ok: false; reason: "not-found" | "translation-missing" | "sandbox-blocked" | "fair-use-limit" | "tts-failed"; fairUse?: FairUseStatus; message?: string }
> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const isFounder = Boolean((admin as { isFounder?: boolean }).isFounder);
  if (isSandboxBlocked(admin.familyId, "ai-spend")) {
    return { ok: false, reason: "sandbox-blocked" };
  }

  const fairUse = await readReRecordFairUse(admin.familyId, isFounder);
  if (!fairUse.allowed) {
    return { ok: false, reason: "fair-use-limit", fairUse };
  }

  const { data: c } = await db()
    .from("activity_concepts")
    .select("id, concept_key, label")
    .eq("id", input.conceptId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (!c) return { ok: false, reason: "not-found" };

  const spokenLabel =
    locale === PRIMARY_VOICE_LOCALE
      ? normalizeSpokenText(c.label)
      : await resolveConceptTranslation(admin.familyId, c.concept_key, locale);
  if (!spokenLabel) {
    return { ok: false, reason: "translation-missing" };
  }

  const override = input.pronunciationOverride?.trim() || null;
  const labelSpec = resolvePronunciationTtsText({
    realLabel: spokenLabel,
    pronunciationOverride: override,
    templateKind: "label",
    locale,
  });
  if (!labelSpec) return { ok: false, reason: "not-found" };

  const allRequests: ClipRequest[] = [
    { kind: "custom", speaker: "bear", text: labelSpec.cacheText, ttsText: labelSpec.ttsText },
    { kind: "custom", speaker: "child", text: labelSpec.cacheText, ttsText: labelSpec.ttsText },
  ];
  for (const tpl of ACTIVITY_SENTENCE_TEMPLATES) {
    if (tpl.speaker === "bear") continue;
    const tplSpec = resolvePronunciationTtsText({
      realLabel: spokenLabel,
      pronunciationOverride: override,
      templateKind: tpl.kind,
      locale,
    });
    if (tplSpec) {
      allRequests.push({ kind: tpl.kind, speaker: tpl.speaker, text: tplSpec.cacheText, ttsText: tplSpec.ttsText });
    }
  }
  for (const kind of BEAR_RERECORD_KINDS) {
    const bearSpec = resolvePronunciationTtsText({
      realLabel: spokenLabel,
      pronunciationOverride: override,
      templateKind: kind,
      locale,
    });
    if (bearSpec) {
      allRequests.push({ kind, speaker: "bear", text: bearSpec.cacheText, ttsText: bearSpec.ttsText });
    }
  }

  const target: ReRecordTarget = input.target ?? "both";
  const requests = filterRequestsByTarget(allRequests, target);
  if (requests.length === 0) return { ok: false, reason: "not-found" };

  try {
    await backupExistingClipsBeforeOverwrite(admin.familyId, locale, requests);
    await ensureCarrierClips(admin.familyId, locale);
    const recordedClips = await ensureClips(admin.familyId, locale, requests, {
      chargeUnits: 1,
      conceptId: c.id,
      overwrite: true,
    });
    await db()
      .from("activity_concepts")
      .update({ voice_state: "ready", voice_label: spokenLabel })
      .eq("id", c.id)
      .eq("family_id", admin.familyId);
    await db().from("voice_events").insert({
      family_id: admin.familyId,
      kind: "manual_rerecord",
      outcome: "recorded",
      view: "admin",
      device_id: "server",
      source: "voice_rerecord",
      text: override ? `${spokenLabel} (${override})` : spokenLabel,
      occurred_at: new Date().toISOString(),
    });
    if (input.scope === "standard" && isFounder) {
      await propagateStandardVoiceSafely(c.concept_key ?? null, "voice-rerecord-standard");
    }
    const details = await getActivityVoiceDetails(accessToken, { conceptId: c.id, locale });
    if (!details) return { ok: false, reason: "not-found" };
    return {
      ok: true,
      details,
      recordedPhraseKeys: recordedClips.map((clip) => clip.phraseKey),
    };
  } catch (err) {
    return {
      ok: false,
      reason: "tts-failed",
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function restoreActivityVoiceBackup(
  accessToken: string,
  input: { conceptId: string; locale: VoiceLocale },
): Promise<
  | { ok: true; details: ActivityVoiceDetails; restoredPhraseKeys: string[] }
  | { ok: false; reason: "not-found" | "no-backup" }
> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const settings = await readVoiceSettings(admin.familyId);
  const { data: c } = await db()
    .from("activity_concepts")
    .select("id, concept_key, label")
    .eq("id", input.conceptId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (!c) return { ok: false, reason: "not-found" };

  const spokenLabel =
    locale === PRIMARY_VOICE_LOCALE
      ? normalizeSpokenText(c.label)
      : await resolveConceptTranslation(admin.familyId, c.concept_key, locale);
  const cleanLabel = spokenLabel ? spokenLabel.replace(/[.!?]+$/g, "").trim() : "";
  if (!cleanLabel) return { ok: false, reason: "not-found" };

  const candidateRequests: ClipRequest[] = [
    { kind: "custom", speaker: "bear", text: cleanLabel },
    { kind: "custom", speaker: "child", text: cleanLabel },
  ];
  for (const tpl of ACTIVITY_SENTENCE_TEMPLATES) {
    if (tpl.speaker === "bear") continue;
    const sentence = buildSentence(tpl.kind, cleanLabel, locale);
    if (sentence) candidateRequests.push({ kind: tpl.kind, speaker: tpl.speaker, text: sentence });
  }
  for (const kind of BEAR_RERECORD_KINDS) {
    const sentence = buildSentence(kind, cleanLabel, locale);
    if (sentence) candidateRequests.push({ kind, speaker: "bear", text: sentence });
  }

  const keys = candidateRequests
    .map((req) => identityFor(req, locale, settings))
    .filter((id) => id.text.length > 0 && id.voiceId.length > 0)
    .map((id) => clipKey(id));
  if (keys.length === 0) return { ok: false, reason: "no-backup" };

  const { data: rows } = await db()
    .from("voice_clips")
    .select("phrase_key, storage_path")
    .eq("family_id", admin.familyId)
    .in("phrase_key", keys);

  const restoredPhraseKeys: string[] = [];
  const backupsToRemove: string[] = [];
  for (const row of (rows ?? []) as Array<{ phrase_key: string; storage_path: string }>) {
    const backupPath = backupPathForClip(row.storage_path);
    const { data: blob } = await supabaseAdmin.storage.from(VOICE_BUCKET).download(backupPath);
    if (!blob) continue;
    const buf = new Uint8Array(await blob.arrayBuffer());
    const { error: upErr } = await supabaseAdmin.storage.from(VOICE_BUCKET).upload(row.storage_path, buf, {
      contentType: "audio/mpeg",
      upsert: true,
    });
    if (!upErr) {
      restoredPhraseKeys.push(row.phrase_key);
      backupsToRemove.push(backupPath);
    }
  }
  if (restoredPhraseKeys.length === 0) return { ok: false, reason: "no-backup" };
  if (backupsToRemove.length > 0) {
    await supabaseAdmin.storage.from(VOICE_BUCKET).remove(backupsToRemove);
  }
  await db().from("voice_events").insert({
    family_id: admin.familyId,
    kind: "voice_restore",
    outcome: "restored",
    view: "admin",
    device_id: "server",
    source: "voice_rerecord",
    text: `${spokenLabel} (backup restored)`,
    occurred_at: new Date().toISOString(),
  });
  const details = await getActivityVoiceDetails(accessToken, { conceptId: c.id, locale });
  if (!details) return { ok: false, reason: "not-found" };
  return { ok: true, details, restoredPhraseKeys };
}

/** Guided Talker Studio uses the same clip identity, synthesis and speaker queue. */
export async function getTalkStudioVoice(accessToken: string, input: { text: string; locale: VoiceLocale }) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const text = normalizeSpokenText(input.text);
  const settings = await readVoiceSettings(admin.familyId);
  const clips = await Promise.all((["child", "bear"] as const).map(async (speaker) => {
    const identity = identityFor({ kind: "custom", speaker, text }, input.locale, settings);
    if (!identity.voiceId) return { speaker, url: null, phraseKey: null, hasBackup: false };
    const key = clipKey(identity);
    const { data } = await db().from("voice_clips").select("storage_path").eq("family_id", admin.familyId).eq("phrase_key", key).maybeSingle();
    let hasBackup = false;
    if (data?.storage_path) {
      const backupPath = `talk-backups/${data.storage_path}`;
      const split = backupPath.lastIndexOf("/");
      const { data: files } = await supabaseAdmin.storage.from(VOICE_BUCKET).list(backupPath.slice(0, split), { search: backupPath.slice(split + 1), limit: 1 });
      hasBackup = Boolean(files?.some((file) => file.name === backupPath.slice(split + 1)));
    }
    return { speaker, phraseKey: key, url: data?.storage_path ? await signed(data.storage_path) : null, hasBackup };
  }));
  return { clips, hasChildVoice: Boolean(childVoiceForSettings(input.locale, settings)), fairUse: await readReRecordFairUse(admin.familyId, admin.isFounder), isFounder: admin.isFounder };
}

export async function recordTalkStudioVoice(accessToken: string, input: { text: string; locale: VoiceLocale; speaker: VoiceSpeaker; pronunciation?: string | null; overwrite: boolean }) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { normalizeTalkWording } = await import("@elija-os/core/talk/talkWording");
  const text = normalizeTalkWording(input.text);
  if (!text) throw new Error("talk-wording-invalid");
  const settings = await readVoiceSettings(admin.familyId);
  const req: ClipRequest = { kind: "custom", speaker: input.speaker, text, ttsText: input.pronunciation?.trim() || text };
  const identity = identityFor(req, input.locale, settings);
  if (!identity.voiceId) throw new Error("talk-studio-child-voice-missing");
  const key = clipKey(identity);
  const { data: existing } = await db().from("voice_clips").select("storage_path").eq("family_id", admin.familyId).eq("phrase_key", key).maybeSingle();
  if (input.overwrite || !existing) {
    const { assertSandboxAllowed } = await import("./demoSandbox.server");
    assertSandboxAllowed(admin.familyId, "ai-spend");
    if (input.overwrite) {
      const { data: claimed, error } = await supabaseAdmin.rpc("claim_talk_voice_retake", { _family: admin.familyId, _founder: admin.isFounder, _text: text });
      if (error) throw new Error("talk-studio-retake-check-failed");
      if (!claimed) throw new Error("talk-studio-fair-use-limit");
      // A backup failure blocks overwrite: a good existing take is never lost.
      if (existing?.storage_path) {
        const { data: blob, error: readError } = await supabaseAdmin.storage.from(VOICE_BUCKET).download(existing.storage_path);
        if (readError || !blob) throw new Error("talk-studio-backup-failed");
        const { error: backupError } = await supabaseAdmin.storage.from(VOICE_BUCKET).upload(`talk-backups/${existing.storage_path}`, blob, { contentType: "audio/mpeg", upsert: true });
        if (backupError) throw new Error("talk-studio-backup-failed");
      }
    }
  }
  const recorded = await ensureClips(admin.familyId, input.locale, [req], { chargeUnits: 1, overwrite: input.overwrite });
  if (!recorded.some((clip) => clip.url)) throw new Error("talk-studio-record-failed");
  return { phraseKeys: recorded.map((clip) => clip.phraseKey), voice: await getTalkStudioVoice(accessToken, input) };
}

export async function restoreTalkStudioVoice(accessToken: string, input: { text: string; locale: VoiceLocale; speaker: VoiceSpeaker }) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const settings = await readVoiceSettings(admin.familyId);
  const key = clipKey(identityFor({ kind: "custom", speaker: input.speaker, text: input.text }, input.locale, settings));
  const { data: existing } = await db().from("voice_clips").select("storage_path").eq("family_id", admin.familyId).eq("phrase_key", key).maybeSingle();
  if (!existing?.storage_path) throw new Error("talk-studio-backup-missing");
  const { data: blob, error: downloadError } = await supabaseAdmin.storage.from(VOICE_BUCKET).download(`talk-backups/${existing.storage_path}`);
  if (downloadError || !blob) throw new Error("talk-studio-backup-missing");
  const { error } = await supabaseAdmin.storage.from(VOICE_BUCKET).upload(existing.storage_path, blob, { contentType: "audio/mpeg", upsert: true });
  if (error) throw new Error("talk-studio-restore-failed");
  await db().from("voice_events").insert({ family_id: admin.familyId, kind: "voice_restore", outcome: "restored", view: "admin", device_id: "server", source: "talk_studio", text: input.text, occurred_at: new Date().toISOString() });
  return { phraseKeys: [key], voice: await getTalkStudioVoice(accessToken, input) };
}
