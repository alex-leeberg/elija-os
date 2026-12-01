/**
 * childVoice.server — the premium "voice of your child".
 *
 * The whole feature is one guarded pipeline:
 *   intro → consent → collected material → generated voice → paid voiceover.
 *
 * Design decisions that must not be softened later:
 * - Cloning takes the CLANG of a voice, not words. Nothing has to be repeated,
 *   nothing is transcribed: any natural speech works and short snippets add up.
 *   The gate is "enough seconds", never "the prescribed sentences".
 * - A child's voice is a biometric-grade trait. Raw recordings live ONLY in the
 *   private `voice-samples` bucket, never public, and are deletable in one step.
 * - Consent is stored with a timestamp and the parent's user id. Nothing is
 *   recorded, uploaded or generated before it exists.
 * - Generating and previewing the voice are FREE, and may be repeated. A family
 *   must hear the result before spending a single fish; only the full voiceover
 *   run is charged.
 * - The public demo may look at every step but produces nothing (sandbox gate).
 *
 * SECURITY: server-only. Never import from a client surface.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchAllRows } from "./fetchAllRows";
import {
  CHILD_VOICE_MAX_SAMPLES,
  afterDelete,
  afterMaterialChange,
  afterRerecord,
  canGenerate,
  canRecord,
  canVoiceover,
  collectedSeconds,
  type ChildVoiceSample,
  type ChildVoiceStatus,
} from "@elija-os/core/voice/childVoiceFlow";
import {
  CHILD_VOICE_CLONE_ACTION,
  childVoicePackFish,
} from "@elija-os/core/voice/childVoicePricing";
import { clipKey, clipStoragePath, normalizeSpokenText } from "@elija-os/core/voice/clipKey";
import type { VoiceLocale } from "@elija-os/core/voice/utterance";
import { modularCarrierSpecs, PRIMARY_VOICE_LOCALE } from "@elija-os/core/voice/voiceModules";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isSandboxBlocked } from "@/lib/demo/sandboxPolicy";
import { assertSandboxAllowed } from "./demoSandbox.server";
import { assertFishForAction, chargeFixedFish } from "./aiBudget.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import {
  VOICE_BUCKET,
  readVoiceSettings,
  signed,
  synthesize,
  type VoiceSettings,
} from "./voice.server";

const db = () => supabaseAdmin as any;

export const VOICE_SAMPLE_BUCKET = "voice-samples";
const SAMPLE_URL_TTL_SECONDS = 60 * 60;

/**
 * Guard shared by every producing write: only inside a real, paying family.
 *
 * Uses the shared `demo-sandbox-blocked:<action>` contract so the client shows
 * the explainable demo drawer instead of a raw error key in a red toast.
 */
function assertNotSandbox(familyId: string) {
  // One single list of "what a visitor may not do" — never a local copy.
  assertSandboxAllowed(familyId, "ai-spend");
}

async function writeSettings(familyId: string, update: Record<string, unknown>) {
  const { error } = await db().from("family_settings").update(update).eq("family_id", familyId);
  if (error) throw new Error(`child-voice-write-failed: ${error.message}`);
}

/** One collected snippet, plus a short-lived link so the parent can hear it. */
export type ChildVoiceSampleView = ChildVoiceSample & { url: string | null };

export type ChildVoiceState = {
  status: ChildVoiceStatus;
  /** The collected snippets with signed URLs, newest last. */
  samples: ChildVoiceSampleView[];
  /** Total collected seconds — the number the progress bar shows. */
  seconds: number;
  /** Price of the paid voiceover run, in fish. */
  voiceoverFish: number;
  /** How many child sentences the voiceover run would produce. */
  sentenceCount: number;
  /** True inside the public demo: everything is visible, nothing is produced. */
  demoBlocked: boolean;
};

async function childSentenceCount(familyId: string): Promise<number> {
  const { data } = await db()
    .from("activity_concepts")
    .select("label")
    .eq("family_id", familyId)
    .is("deleted_at", null)
    .limit(500);
  const labels = ((data ?? []) as Array<{ label: string | null }>)
    .map((row) => normalizeSpokenText(row.label ?? "").replace(/[.!?]+$/g, "").trim())
    .filter(Boolean);
  // Modular voice: child carrier phrases once + 1 clean label per activity in primary locale.
  const childCarriers = modularCarrierSpecs(PRIMARY_VOICE_LOCALE).filter((s) => s.speaker === "child").length;
  return childCarriers + new Set(labels).size;
}

export async function getChildVoiceState(accessToken: string): Promise<ChildVoiceState> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const settings = await readVoiceSettings(admin.familyId);
  const samples: ChildVoiceSampleView[] = [];
  for (const sample of settings.childVoice.samples) {
    const { data } = await supabaseAdmin.storage
      .from(VOICE_SAMPLE_BUCKET)
      .createSignedUrl(sample.path, SAMPLE_URL_TTL_SECONDS);
    samples.push({ ...sample, url: data?.signedUrl ?? null });
  }
  return {
    status: settings.childVoice,
    samples,
    seconds: collectedSeconds(settings.childVoice),
    voiceoverFish: childVoicePackFish(),
    sentenceCount: await childSentenceCount(admin.familyId),
    demoBlocked: isSandboxBlocked(admin.familyId, "ai-spend"),
  };
}

/** Step 0 — the parent has read what the feature is and what it costs. */
export async function markChildVoiceIntroSeen(accessToken: string): Promise<ChildVoiceState> {
  const admin = await getVerifiedAdminFamily(accessToken);
  await writeSettings(admin.familyId, { child_voice_intro_at: new Date().toISOString() });
  return getChildVoiceState(accessToken);
}

/** Step 1 — the parent actively confirms. Stored with who and when. */
export async function giveChildVoiceConsent(
  accessToken: string,
  input: { accepted: boolean },
): Promise<ChildVoiceState> {
  const admin = await getVerifiedAdminFamily(accessToken);
  // Consent produces nothing and spends nothing: the public demo may walk this
  // step so the whole flow stays inspectable. Producing steps stay gated.
  if (!input.accepted) throw new Error("child-voice-consent-required");
  await writeSettings(admin.familyId, {
    child_voice_consent_at: new Date().toISOString(),
    child_voice_consent_by: admin.userId,
  });
  return getChildVoiceState(accessToken);
}

function sampleExtension(contentType: string): string {
  if (contentType.includes("mp4") || contentType.includes("m4a")) return "m4a";
  if (contentType.includes("mpeg") || contentType.includes("mp3")) return "mp3";
  if (contentType.includes("wav")) return "wav";
  if (contentType.includes("ogg")) return "ogg";
  return "webm";
}

/**
 * Step 2 — store one snippet. The audio arrives base64-encoded because the RPC
 * boundary carries plain data only; it goes straight into the private bucket and
 * is never returned to any other family. Video is turned into audio in the
 * browser before it gets here, so this only ever sees sound.
 */
export async function saveChildVoiceSample(
  accessToken: string,
  input: {
    audioBase64: string;
    contentType: string;
    seconds: number;
    source: ChildVoiceSample["source"];
  },
): Promise<ChildVoiceState> {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertNotSandbox(admin.familyId);
  const settings = await readVoiceSettings(admin.familyId);
  if (!canRecord(settings.childVoice)) {
    throw new Error(
      settings.childVoice.samples.length >= CHILD_VOICE_MAX_SAMPLES
        ? "child-voice-too-many-samples"
        : "child-voice-consent-required",
    );
  }

  const extension = sampleExtension(input.contentType);
  const path = `${admin.familyId}/${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${extension}`;
  const bytes = Buffer.from(input.audioBase64, "base64");
  if (bytes.byteLength < 1_000) throw new Error("child-voice-sample-too-short");

  const { error: upErr } = await supabaseAdmin.storage
    .from(VOICE_SAMPLE_BUCKET)
    .upload(path, bytes, { contentType: input.contentType || "audio/webm", upsert: true });
  if (upErr) throw new Error(`child-voice-upload-failed: ${upErr.message}`);

  // New material makes an existing generated voice wrong — drop it.
  const next = afterMaterialChange({
    ...settings.childVoice,
    samples: [
      ...settings.childVoice.samples,
      { path, seconds: Math.max(0, Math.round(input.seconds)), source: input.source },
    ],
  });
  await deleteRemoteVoice(settings.childVoice.clonedVoiceId);
  await writeSettings(admin.familyId, {
    child_voice_samples: next.samples,
    child_voice_sample_paths: next.samples.map((s) => s.path),
    child_cloned_voice_id: null,
    child_voice_mode: next.mode,
  });
  return getChildVoiceState(accessToken);
}

/** Step 2b — remove a single snippet the parent is not happy with. */
export async function deleteChildVoiceSample(
  accessToken: string,
  input: { path: string },
): Promise<ChildVoiceState> {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertNotSandbox(admin.familyId);
  const settings = await readVoiceSettings(admin.familyId);
  const keep = settings.childVoice.samples.filter((s) => s.path !== input.path);
  if (keep.length === settings.childVoice.samples.length) return getChildVoiceState(accessToken);

  await supabaseAdmin.storage.from(VOICE_SAMPLE_BUCKET).remove([input.path]);
  const next = afterMaterialChange({ ...settings.childVoice, samples: keep });
  await deleteRemoteVoice(settings.childVoice.clonedVoiceId);
  await writeSettings(admin.familyId, {
    child_voice_samples: next.samples,
    child_voice_sample_paths: next.samples.map((s) => s.path),
    child_cloned_voice_id: null,
    child_voice_mode: next.mode,
  });
  return getChildVoiceState(accessToken);
}

/** Step 2c — start over: all material and the voice go away, consent stays. */
export async function resetChildVoiceSamples(accessToken: string): Promise<ChildVoiceState> {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertNotSandbox(admin.familyId);
  const settings = await readVoiceSettings(admin.familyId);
  const paths = settings.childVoice.samples.map((s) => s.path);
  if (paths.length > 0) {
    await supabaseAdmin.storage.from(VOICE_SAMPLE_BUCKET).remove(paths);
  }
  await deleteRemoteVoice(settings.childVoice.clonedVoiceId);
  const reset = afterRerecord(settings.childVoice);
  await writeSettings(admin.familyId, {
    child_voice_samples: [],
    child_voice_sample_paths: [],
    child_cloned_voice_id: null,
    child_voice_mode: reset.mode,
  });
  return getChildVoiceState(accessToken);
}

async function elevenLabsKey(): Promise<string> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("child-voice-missing-ELEVENLABS_API_KEY");
  return key;
}

async function deleteRemoteVoice(voiceId: string | null) {
  if (!voiceId) return;
  try {
    const key = await elevenLabsKey();
    const res = await fetch(`https://api.elevenlabs.io/v1/voices/${voiceId}`, {
      method: "DELETE",
      headers: { "xi-api-key": key },
    });
    if (!res.ok && res.status !== 404) {
      console.error(`[childVoice] remote delete failed [${res.status}]: ${await res.text()}`);
    }
  } catch (err) {
    console.error("[childVoice] remote delete threw", err);
  }
}

/**
 * Step 3 — generate the voice from all collected snippets, free of charge and
 * repeatable, and return a preview line the parent can judge before paying.
 */
export async function cloneChildVoice(
  accessToken: string,
  input: { locale: VoiceLocale },
): Promise<{ state: ChildVoiceState; previewUrl: string | null }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertNotSandbox(admin.familyId);
  const settings = await readVoiceSettings(admin.familyId);
  if (!canGenerate(settings.childVoice)) throw new Error("child-voice-material-missing");

  // "Generate again" must not leave orphaned voices behind at the service.
  await deleteRemoteVoice(settings.childVoice.clonedVoiceId);

  const form = new FormData();
  form.append("name", `elija-child-${admin.familyId.slice(0, 8)}-${Date.now().toString(36)}`);
  form.append("remove_background_noise", "true");
  form.append(
    "description",
    "Elija OS child talker voice, created from parent-consented recordings.",
  );
  for (const [i, sample] of settings.childVoice.samples.entries()) {
    const { data, error } = await supabaseAdmin.storage
      .from(VOICE_SAMPLE_BUCKET)
      .download(sample.path);
    if (error || !data)
      throw new Error(`child-voice-sample-read-failed: ${error?.message ?? sample.path}`);
    form.append("files", data, `sample${i + 1}.${sample.path.split(".").pop() ?? "webm"}`);
  }

  const res = await fetch("https://api.elevenlabs.io/v1/voices/add", {
    method: "POST",
    headers: { "xi-api-key": await elevenLabsKey() },
    body: form,
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`child-voice-clone-failed [${res.status}]: ${body}`);
  }
  const json = (await res.json()) as { voice_id?: string };
  const voiceId = typeof json.voice_id === "string" ? json.voice_id : "";
  if (!voiceId) throw new Error("child-voice-clone-failed: no voice id returned");

  // The voice exists but is NOT in use yet: mode stays "preset" until the
  // parent confirms the preview and pays for the voiceover.
  await writeSettings(admin.familyId, {
    child_cloned_voice_id: voiceId,
    child_voice_mode: "preset",
  });

  // The voice is the valuable part — a failing sample line must never make the
  // whole generation look failed. The parent can simply play a line afterwards.
  let previewUrl: string | null = null;
  try {
    previewUrl = await produceClip(admin.familyId, {
      locale: input.locale,
      voiceId,
      text: input.locale === "en" ? "I do not want to go by car." : "Ich möchte nicht Auto fahren.",
    });
  } catch (error) {
    console.error("child-voice-preview-clip-failed", error);
  }
  return { state: await getChildVoiceState(accessToken), previewUrl };
}

/** One cached clip, produced once, replayed from storage afterwards. */
async function produceClip(
  familyId: string,
  input: { locale: VoiceLocale; voiceId: string; text: string },
): Promise<string | null> {
  const identity = {
    locale: input.locale,
    speaker: "child" as const,
    voiceId: input.voiceId,
    text: normalizeSpokenText(input.text),
  };
  const key = clipKey(identity);
  const path = clipStoragePath(familyId, identity);
  const { data: existing } = await db()
    .from("voice_clips")
    .select("storage_path")
    .eq("family_id", familyId)
    .eq("phrase_key", key)
    .maybeSingle();
  if (existing?.storage_path) return signed(existing.storage_path);

  const audio = await synthesize(identity.text, identity.voiceId);
  const { error: upErr } = await supabaseAdmin.storage
    .from(VOICE_BUCKET)
    .upload(path, audio, { contentType: "audio/mpeg", upsert: true });
  if (upErr) throw new Error(`child-voice-clip-upload-failed: ${upErr.message}`);
  const { error: insErr } = await db().from("voice_clips").insert({
    family_id: familyId,
    phrase_key: key,
    
    speaker: "child",
    locale: identity.locale,
    voice_id: identity.voiceId,
    spoken_text: identity.text,
    storage_path: path,
  });
  if (insErr && !`${insErr.message}`.includes("duplicate key")) {
    throw new Error(`child-voice-clip-row-failed: ${insErr.message}`);
  }
  return signed(path);
}

/** A free extra preview line, so a parent can judge more than one sentence. */
export async function previewChildVoiceLine(
  accessToken: string,
  input: { locale: VoiceLocale; kind: "refuse" | "want" },
): Promise<string | null> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const settings = await readVoiceSettings(admin.familyId);
  const voiceId = settings.childVoice.clonedVoiceId;
  if (!voiceId) throw new Error("child-voice-missing");
  const text =
    input.kind === "refuse"
      ? input.locale === "en"
        ? "I do not want to go by car."
        : "Ich möchte nicht Auto fahren."
      : input.locale === "en"
        ? "I want to go by car."
        : "Ich möchte Auto fahren.";
  if (isSandboxBlocked(admin.familyId, "ai-spend")) return null;
  return produceClip(admin.familyId, { locale: input.locale, voiceId, text });
}

/**
 * Step 4 — the only paid step: record every child sentence with the cloned
 * voice and switch the Kid View over to it. Charged once, after the run.
 */
export async function recordAllWithChildVoice(
  accessToken: string,
): Promise<{ state: ChildVoiceState; produced: number }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertNotSandbox(admin.familyId);
  const settings = await readVoiceSettings(admin.familyId);
  if (!canVoiceover(settings.childVoice)) throw new Error("child-voice-missing");
  const voiceId = settings.childVoice.clonedVoiceId!;

  await assertFishForAction(admin.familyId, CHILD_VOICE_CLONE_ACTION as any);

  const { data } = await db()
    .from("activity_concepts")
    .select("label")
    .eq("family_id", admin.familyId)
    .is("deleted_at", null)
    .limit(500);
  const labels = Array.from(
    new Set(
      ((data ?? []) as Array<{ label: string | null }>)
        .map((row) => normalizeSpokenText(row.label ?? "").replace(/[.!?]+$/g, "").trim())
        .filter(Boolean),
    ),
  );

  let produced = 0;
  const locale = PRIMARY_VOICE_LOCALE;
  for (const carrier of modularCarrierSpecs(locale)) {
    if (carrier.speaker !== "child") continue;
    await produceClip(admin.familyId, { locale, voiceId, text: carrier.text });
    produced += 1;
  }
  for (const label of labels) {
    await produceClip(admin.familyId, { locale, voiceId, text: label });
    produced += 1;
  }

  // Only now does the child actually speak with their own voice.
  await writeSettings(admin.familyId, { child_voice_mode: "cloned" });
  await chargeFixedFish(admin.familyId, CHILD_VOICE_CLONE_ACTION as any);
  return { state: await getChildVoiceState(accessToken), produced };
}

/** Delete everything: remote voice, raw samples, clips, consent. */
export async function deleteChildVoice(accessToken: string): Promise<ChildVoiceState> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const settings: VoiceSettings = await readVoiceSettings(admin.familyId);
  const voiceId = settings.childVoice.clonedVoiceId;
  await deleteRemoteVoice(voiceId);

  const paths = settings.childVoice.samples.map((s) => s.path);
  if (paths.length > 0) {
    await supabaseAdmin.storage.from(VOICE_SAMPLE_BUCKET).remove(paths);
  }

  if (voiceId) {
    const { data: clips } = await fetchAllRows((from, to) =>
      db()
        .from("voice_clips")
        .select("storage_path")
        .eq("family_id", admin.familyId)
        .eq("voice_id", voiceId)
        .order("id", { ascending: true })
        .range(from, to),
    );
    const clipPaths = ((clips ?? []) as Array<{ storage_path: string }>).map((r) => r.storage_path);
    if (clipPaths.length > 0) {
      for (let i = 0; i < clipPaths.length; i += 1000) {
        await supabaseAdmin.storage.from(VOICE_BUCKET).remove(clipPaths.slice(i, i + 1000));
      }
      await db()
        .from("voice_clips")
        .delete()
        .eq("family_id", admin.familyId)
        .eq("voice_id", voiceId);
    }
  }

  const cleared = afterDelete();
  await writeSettings(admin.familyId, {
    child_voice_samples: [],
    child_voice_sample_paths: [],
    child_cloned_voice_id: null,
    child_voice_mode: cleared.mode,
    child_voice_consent_at: null,
    child_voice_consent_by: null,
    child_voice_intro_at: null,
  });
  return getChildVoiceState(accessToken);
}
