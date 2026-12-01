/**
 * talkWording.server — the family's own formulation of a talker sentence.
 *
 * The board owns the places; only the WORDING may differ. Every wording ever
 * used stays as a row, so a family can go back to an earlier sentence — and
 * because a clip is keyed by its text, going back costs no new recording.
 *
 * SECURITY: server-only. Public-demo visitors are blocked before any write, so
 * no visitor can spend voice credits.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  activeTalkWordings,
  normalizeTalkWording,
  talkWordingHistory,
  type TalkWordingRow,
} from "@elija-os/core/talk/talkWording";
import { talkPhrase, type TalkPhraseId } from "@elija-os/core/talk/talkBoard";
import {
  parseTalkDynamicSlotKey,
  talkDynamicSentence,
} from "@elija-os/core/talk/talkDynamic";
import { isTalkCustomSlotKey, isTalkSlotKey } from "@elija-os/core/talk/talkSymbols";

import { talkPhraseText } from "@elija-os/core/talk/talkUtterance";
import type { VoiceLocale } from "@elija-os/core/voice/utterance";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { assertSandboxAllowed } from "./demoSandbox.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const db = () => supabaseAdmin as any;

export type TalkWordingScope = "family" | "global";

/** Every wording row that may apply to this family (own rows + standards). */
export async function loadTalkWordingRows(familyId: string): Promise<TalkWordingRow[]> {
  const { data, error } = await db()
    .from("talk_phrase_wordings")
    .select("family_id, phrase_id, locale, text, is_active")
    .or(`family_id.is.null,family_id.eq.${familyId}`);
  if (error) {
    console.error("[talkWording] read-failed", error.message);
    return [];
  }
  return ((data ?? []) as any[]).map((row) => ({
    familyId: (row.family_id as string | null) ?? null,
    phraseId: row.phrase_id as string,
    locale: row.locale as string,
    text: row.text as string,
    isActive: row.is_active === true,
  }));
}

/**
 * Read-only: `phrase_id → sentence` for this family and locale.
 *
 * Both the child's tiles and the parents' board label themselves from this, so
 * what a child READS is always what the talker SPEAKS. Never records anything,
 * so the public demo may call it freely.
 */
export async function getTalkWordingMap(
  accessToken: string,
  input: { locale: VoiceLocale },
): Promise<{ locale: VoiceLocale; wordings: Record<string, string> }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  const rows = await loadTalkWordingRows(admin.familyId);
  const map = activeTalkWordings(rows, admin.familyId, locale);
  return { locale, wordings: Object.fromEntries(map) };
}

type Admin = Awaited<ReturnType<typeof getVerifiedAdminFamily>>;

function assertPhrase(phraseId: string): TalkPhraseId {
  // Own sentences (`talk.custom.<key>`) and family lists (`talk.food.<key>`,
  // people, topic) are places too — they have no shipped sentence, only the
  // wording the family stored for them. Free keys are still rejected.
  if (isTalkCustomSlotKey(phraseId) || isTalkSlotKey(phraseId)) return phraseId as TalkPhraseId;
  if (!talkPhrase(phraseId as TalkPhraseId)) throw new Error("talk-phrase-unknown");
  return phraseId as TalkPhraseId;
}

/**
 * The sentence a place falls back to. Fixed places carry a shipped sentence;
 * a food/person/topic place falls back to the name the family gave the item,
 * which the caller passes in.
 */
function fallbackFor(phraseId: string, locale: VoiceLocale, given?: string | null): string {
  const shipped = talkPhraseText(phraseId as TalkPhraseId, locale);
  if (shipped) return shipped;
  const name = normalizeTalkWording(given) ?? "";
  const dynamic = parseTalkDynamicSlotKey(phraseId);
  // A theme is talked ABOUT, so its default sentence is a full sentence, not
  // just the word on the tile.
  if (dynamic && name) return talkDynamicSentence(dynamic.area, name, locale);
  return name;
}


function assertScope(admin: Admin, scope: TalkWordingScope): void {
  if (scope === "global" && !admin.isFounder) throw new Error("talk-standard-founder-required");
}

function ownerOf(admin: Admin, scope: TalkWordingScope): string | null {
  return scope === "global" ? null : admin.familyId;
}

export type TalkWordingEntry = {
  id: string;
  text: string;
  isActive: boolean;
  scope: TalkWordingScope;
  createdAt: string;
  /** A stored recording exists — reusing this wording costs nothing. */
  hasClip: boolean;
  clipUrl: string | null;
};

/**
 * The wording of one place plus its earlier fassungen, each with a truthful
 * "already recorded" flag and a playable link when a clip exists.
 */
export async function listTalkWordings(
  accessToken: string,
  input: { phraseId: string; locale: VoiceLocale; fallbackText?: string | null },
): Promise<{
  phraseId: string;
  locale: VoiceLocale;
  isFounder: boolean;
  defaultText: string;
  activeText: string;
  activeScope: TalkWordingScope | null;
  versions: TalkWordingEntry[];
}> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const phraseId = assertPhrase(input.phraseId);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";

  const { data } = await db()
    .from("talk_phrase_wordings")
    .select("id, family_id, text, is_active, created_at")
    .eq("phrase_id", phraseId)
    .eq("locale", locale)
    .or(`family_id.is.null,family_id.eq.${admin.familyId}`)
    .order("created_at", { ascending: false })
    .limit(60);

  const rows = ((data ?? []) as any[]).map((row) => ({
    id: row.id as string,
    text: row.text as string,
    isActive: row.is_active === true,
    scope: (row.family_id === null ? "global" : "family") as TalkWordingScope,
    createdAt: String(row.created_at ?? ""),
  }));

  const defaultText = fallbackFor(phraseId, locale, input.fallbackText);
  const activeFamily = rows.find((row) => row.isActive && row.scope === "family");
  const activeGlobal = rows.find((row) => row.isActive && row.scope === "global");
  const active = activeFamily ?? activeGlobal ?? null;

  const { lookupTalkSentenceClip } = await import("./voice.server");
  const shown = talkWordingHistory(rows, 10);
  const versions: TalkWordingEntry[] = [];
  for (const row of shown) {
    const clip = await lookupTalkSentenceClip(admin.familyId, locale, row.text);
    versions.push({ ...row, hasClip: Boolean(clip), clipUrl: clip });
  }

  // The sentence baked into the app is always offered as a version to return to.
  if (defaultText && !versions.some((entry) => entry.text === defaultText)) {
    const clip = await lookupTalkSentenceClip(admin.familyId, locale, defaultText);
    versions.push({
      id: "default",
      text: defaultText,
      isActive: active === null,
      scope: "family",
      createdAt: "",
      hasClip: Boolean(clip),
      clipUrl: clip,
    });
  }

  return {
    phraseId,
    locale,
    isFounder: admin.isFounder,
    defaultText,
    activeText: active?.text ?? defaultText,
    activeScope: active?.scope ?? null,
    versions,
  };
}

/** Retire the currently active row of this owner, keeping it as history. */
async function retireActive(owner: string | null, phraseId: string, locale: string) {
  let query = db()
    .from("talk_phrase_wordings")
    .update({ is_active: false })
    .eq("phrase_id", phraseId)
    .eq("locale", locale)
    .eq("is_active", true);
  query = owner === null ? query.is("family_id", null) : query.eq("family_id", owner);
  const { error } = await query;
  if (error) throw new Error("talk-wording-retire-failed");
}

async function activateText(
  admin: Admin,
  scope: TalkWordingScope,
  phraseId: string,
  locale: string,
  text: string,
) {
  const owner = ownerOf(admin, scope);
  await retireActive(owner, phraseId, locale);

  // Reuse an existing row for the same wording instead of piling up duplicates.
  let existing = db()
    .from("talk_phrase_wordings")
    .select("id")
    .eq("phrase_id", phraseId)
    .eq("locale", locale)
    .eq("text", text)
    .limit(1);
  existing = owner === null ? existing.is("family_id", null) : existing.eq("family_id", owner);
  const { data: found } = await existing;
  const row = ((found ?? []) as any[])[0] ?? null;

  if (row) {
    const { error } = await db()
      .from("talk_phrase_wordings")
      .update({ is_active: true })
      .eq("id", row.id);
    if (error) throw new Error("talk-wording-activate-failed");
    return;
  }
  const { error } = await db().from("talk_phrase_wordings").insert({
    family_id: owner,
    phrase_id: phraseId,
    locale,
    text,
    is_active: true,
    created_by: admin.userId,
  });
  if (error) throw new Error("talk-wording-save-failed");
}

/**
 * Save a new wording and record it straight away — the same rhythm as renaming
 * an activity. Returns the voice state so the drawer can show "wird erstellt"
 * and then "bereit".
 */
export async function saveTalkWording(
  accessToken: string,
  input: {
    phraseId: string;
    locale: VoiceLocale;
    text: string;
    scope: TalkWordingScope;
    fallbackText?: string | null;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const phraseId = assertPhrase(input.phraseId);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  assertScope(admin, input.scope);
  // A public-demo visitor must never spend voice credits.
  assertSandboxAllowed(admin.familyId, "ai-spend");

  const raw = input.text.trim();
  const owner = ownerOf(admin, input.scope);

  // An empty field means: back to the sentence the app ships with.
  if (raw.length === 0) {
    await retireActive(owner, phraseId, locale);
    return { ...(await listTalkWordings(accessToken, { phraseId, locale, fallbackText: input.fallbackText ?? null })), recorded: false };
  }

  const text = normalizeTalkWording(raw);
  if (!text) throw new Error("talk-wording-invalid");

  await activateText(admin, input.scope, phraseId, locale, text);

  const { ensureTalkSentenceClip } = await import("./voice.server");
  let recorded = false;
  try {
    recorded = Boolean(await ensureTalkSentenceClip(admin.familyId, locale, text));
  } catch (err) {
    console.error("[talkWording] record-failed", err instanceof Error ? err.message : err);
  }
  return { ...(await listTalkWordings(accessToken, { phraseId, locale, fallbackText: input.fallbackText ?? null })), recorded };
}

/** Go back to an earlier wording; no new recording when its clip still exists. */
export async function activateTalkWording(
  accessToken: string,
  input: {
    phraseId: string;
    locale: VoiceLocale;
    text: string;
    scope: TalkWordingScope;
    fallbackText?: string | null;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const phraseId = assertPhrase(input.phraseId);
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";
  assertScope(admin, input.scope);

  const text = normalizeTalkWording(input.text);
  const defaultText = fallbackFor(phraseId, locale, input.fallbackText);
  const owner = ownerOf(admin, input.scope);

  const { lookupTalkSentenceClip, ensureTalkSentenceClip } = await import("./voice.server");
  const wanted = text ?? defaultText;
  const hasClip = Boolean(await lookupTalkSentenceClip(admin.familyId, locale, wanted));
  // Only a missing recording spends credits — so the demo is only blocked then.
  if (!hasClip) assertSandboxAllowed(admin.familyId, "ai-spend");

  if (!text || text === defaultText) await retireActive(owner, phraseId, locale);
  else await activateText(admin, input.scope, phraseId, locale, text);

  if (!hasClip) {
    try {
      await ensureTalkSentenceClip(admin.familyId, locale, wanted);
    } catch (err) {
      console.error("[talkWording] record-failed", err instanceof Error ? err.message : err);
    }
  }
  return { ...(await listTalkWordings(accessToken, { phraseId, locale, fallbackText: input.fallbackText ?? null })), recorded: !hasClip };
}
