/**
 * talkPrefs.server — which talker tiles a family shows, in which order, and
 * which sentences they added themselves.
 *
 * Two tables, both scoped like pictures and wordings:
 *   - `talk_slot_prefs`   — hidden / own position per place,
 *   - `talk_custom_phrases` — an own sentence inside an existing area.
 *
 * The eight AREAS never change: a request may only ever hide, reorder or add
 * INSIDE an area. Hiding deletes nothing — picture, sentence and recording stay,
 * and a hidden food still counts in the food diary.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from "crypto";

import { talkArea, type TalkAreaId } from "@elija-os/core/talk/talkBoard";
import { isTalkSlotKey, talkCustomSlotKey } from "@elija-os/core/talk/talkSymbols";
import { normalizeTalkWording } from "@elija-os/core/talk/talkWording";
import { resolveSlotPrefs, type TalkSlotPrefRow } from "@elija-os/core/talk/talkSlotPrefs";
import { normalizeTalkEnergyPoints } from "@elija-os/core/talk/talkSignals";
import type { VoiceLocale } from "@elija-os/core/voice/utterance";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { assertSandboxAllowed } from "./demoSandbox.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const db = () => supabaseAdmin as any;

export type TalkPrefScope = "family" | "global";

type Admin = Awaited<ReturnType<typeof getVerifiedAdminFamily>>;

function assertScope(admin: Admin, scope: TalkPrefScope): void {
  if (scope === "global" && !admin.isFounder) throw new Error("talk-standard-founder-required");
}

function ownerOf(admin: Admin, scope: TalkPrefScope): string | null {
  return scope === "global" ? null : admin.familyId;
}

function assertSlot(slotKey: string): void {
  if (!isTalkSlotKey(slotKey)) throw new Error("talk-slot-unknown");
}

function assertArea(areaId: string): TalkAreaId {
  const area = talkArea(areaId as TalkAreaId);
  if (!area) throw new Error("talk-area-unknown");
  return area.id;
}

/** A short, stable key derived from the sentence — never the sentence itself. */
function phraseKeyFor(text: string): string {
  const slug = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const suffix = randomUUID().replace(/-/g, "").slice(0, 6);
  return `${slug || "satz"}-${suffix}`;
}

/* ------------------------------------------------------------------ reads */

export async function loadTalkSlotPrefRows(familyId: string): Promise<TalkSlotPrefRow[]> {
  const { data, error } = await db()
    .from("talk_slot_prefs")
    .select("family_id, slot_key, is_hidden, sort_index, energy_points, night_available, compact_tiles, tile_labels")
    .or(`family_id.is.null,family_id.eq.${familyId}`);
  if (error) {
    console.error("[talkPrefs] read-failed", error.message);
    return [];
  }
  return ((data ?? []) as any[]).map((row) => ({
    familyId: (row.family_id as string | null) ?? null,
    slotKey: row.slot_key as string,
    isHidden: row.is_hidden === true,
    sortIndex: typeof row.sort_index === "number" ? row.sort_index : null,
    energyPoints: typeof row.energy_points === "number" ? row.energy_points : null,
    nightAvailable: typeof row.night_available === "boolean" ? row.night_available : null,
    compactTiles: typeof row.compact_tiles === "boolean" ? row.compact_tiles : null,
    tileLabels: row.tile_labels ?? {},
  }));
}


export type TalkCustomPhrase = {
  phraseKey: string;
  slotKey: string;
  areaId: string;
  scope: TalkPrefScope;
};

export async function loadTalkCustomPhrases(familyId: string): Promise<TalkCustomPhrase[]> {
  const { data, error } = await db()
    .from("talk_custom_phrases")
    .select("family_id, area_id, phrase_key, created_at")
    .eq("is_deleted", false)
    .eq("is_draft", false)
    .or(`family_id.is.null,family_id.eq.${familyId}`)
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) {
    console.error("[talkPrefs] custom-read-failed", error.message);
    return [];
  }
  return ((data ?? []) as any[]).map((row) => ({
    phraseKey: row.phrase_key as string,
    slotKey: talkCustomSlotKey(row.phrase_key as string),
    areaId: row.area_id as string,
    scope: (row.family_id === null ? "global" : "family") as TalkPrefScope,
  }));
}

/** Everything the child's board and the parents' workbench need in one read. */
export async function getTalkBoardPrefs(accessToken: string): Promise<{
  isFounder: boolean;
  /** Already resolved for THIS family: family row beats founder standard. */
  slots: Record<string, { isHidden: boolean; sortIndex: number | null; energyPoints?: number | null; nightAvailable?: boolean | null; compactTiles?: boolean | null; tileLabels?: Record<string, string> }>;
  custom: TalkCustomPhrase[];
}> {

  const admin = await getVerifiedAdminFamily(accessToken);
  const [rows, custom] = await Promise.all([
    loadTalkSlotPrefRows(admin.familyId),
    loadTalkCustomPhrases(admin.familyId),
  ]);
  const resolved = resolveSlotPrefs(rows, admin.familyId);
  return { isFounder: admin.isFounder, slots: Object.fromEntries(resolved), custom };
}


/* ----------------------------------------------------------------- writes */

async function upsertPref(
  owner: string | null,
  slotKey: string,
  patch: { is_hidden?: boolean; sort_index?: number | null; energy_points?: number | null; night_available?: boolean | null; compact_tiles?: boolean | null },
  actor: string,
) {
  let existing = db().from("talk_slot_prefs").select("id").eq("slot_key", slotKey).limit(1);
  existing = owner === null ? existing.is("family_id", null) : existing.eq("family_id", owner);
  const { data } = await existing;
  const row = ((data ?? []) as any[])[0] ?? null;

  // PATCH semantics: only the named fields move, everything stored stays.
  if (row) {
    const { error } = await db()
      .from("talk_slot_prefs")
      .update({ ...patch, updated_by: actor })
      .eq("id", row.id);
    if (error) throw new Error("talk-pref-save-failed");
    return;
  }
  const { error } = await db()
    .from("talk_slot_prefs")
    .insert({
      family_id: owner,
      slot_key: slotKey,
      is_hidden: patch.is_hidden ?? false,
      sort_index: patch.sort_index ?? null,
      energy_points: patch.energy_points ?? null,
      night_available: patch.night_available ?? null,
      compact_tiles: patch.compact_tiles ?? null,
      created_by: actor,
      updated_by: actor,
    });
  if (error) throw new Error("talk-pref-save-failed");
}

/** Hide one place from the child's talker, or show it again. */
export async function setTalkSlotVisibility(
  accessToken: string,
  input: { slotKey: string; hidden: boolean; scope: TalkPrefScope },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSlot(input.slotKey);
  assertScope(admin, input.scope);
  // Demo visitors may hide/reorder their own sandbox talker (wiped every reset);
  // only shared/canon prefs stay blocked.
  if (ownerOf(admin, input.scope) === null) assertSandboxAllowed(admin.familyId, "talker-curation");
  await upsertPref(
    ownerOf(admin, input.scope),
    input.slotKey,
    { is_hidden: input.hidden },
    admin.userId,
  );
  return { ok: true as const };
}

/**
 * How much energy ONE sentence books when the child taps it.
 *
 * Only the shared ladder is allowed (0 / 9 / 18 / 30, minus or plus), so the
 * percentages in a day stay comparable. `0` is an explicit "books nothing";
 * `null` hands the place back to the shipped default.
 */
export async function setTalkSlotEnergy(
  accessToken: string,
  input: { slotKey: string; points: number | null; scope: TalkPrefScope },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSlot(input.slotKey);
  assertScope(admin, input.scope);
  assertSandboxAllowed(admin.familyId, "talker-curation");
  const points =
    input.points === null ? null : normalizeTalkEnergyPoints(input.points) || 0;
  await upsertPref(
    ownerOf(admin, input.scope),
    input.slotKey,
    { energy_points: points },
    admin.userId,
  );
  return { ok: true as const, points };
}

/** Write a complete, gap-free order for the places of ONE area. */
export async function reorderTalkSlots(
  accessToken: string,
  input: { slotKeys: string[]; scope: TalkPrefScope },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertScope(admin, input.scope);
  // Demo visitors may hide/reorder their own sandbox talker (wiped every reset);
  // only shared/canon prefs stay blocked.
  if (ownerOf(admin, input.scope) === null) assertSandboxAllowed(admin.familyId, "talker-curation");
  const owner = ownerOf(admin, input.scope);
  const keys = input.slotKeys.slice(0, 60);
  keys.forEach(assertSlot);
  // One read, parallel updates, one insert — instead of two round trips per tile.
  let existing = db().from("talk_slot_prefs").select("id, slot_key").in("slot_key", keys);
  existing = owner === null ? existing.is("family_id", null) : existing.eq("family_id", owner);
  const { data, error: readError } = await existing;
  if (readError) throw new Error("talk-pref-save-failed");
  const idByKey = new Map(((data ?? []) as any[]).map((row) => [row.slot_key as string, row.id as string]));
  const updates = keys
    .map((slotKey, index) => ({ slotKey, index, id: idByKey.get(slotKey) }))
    .filter((row) => row.id);
  const results = await Promise.all(
    updates.map((row) =>
      db().from("talk_slot_prefs").update({ sort_index: row.index, updated_by: admin.userId }).eq("id", row.id),
    ),
  );
  if (results.some((r: any) => r.error)) throw new Error("talk-pref-save-failed");
  const inserts = keys
    .map((slotKey, index) => ({ slotKey, index }))
    .filter((row) => !idByKey.has(row.slotKey))
    .map((row) => ({
      family_id: owner,
      slot_key: row.slotKey,
      is_hidden: false,
      sort_index: row.index,
      created_by: admin.userId,
      updated_by: admin.userId,
    }));
  if (inserts.length > 0) {
    const { error } = await db().from("talk_slot_prefs").insert(inserts);
    if (error) throw new Error("talk-pref-save-failed");
  }
  return { ok: true as const };
}

/** Back to the derived order — the automatic one, as if never touched. */
export async function resetTalkSlotOrder(
  accessToken: string,
  input: { slotKeys: string[]; scope: TalkPrefScope },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertScope(admin, input.scope);
  // Demo visitors may hide/reorder their own sandbox talker (wiped every reset);
  // only shared/canon prefs stay blocked.
  if (ownerOf(admin, input.scope) === null) assertSandboxAllowed(admin.familyId, "talker-curation");
  const owner = ownerOf(admin, input.scope);
  for (const slotKey of input.slotKeys.slice(0, 60)) {
    assertSlot(slotKey);
    await upsertPref(owner, slotKey, { sort_index: null }, admin.userId);
  }
  return { ok: true as const };
}

export type CreatedTalkPhrase = {
  slotKey: string;
  areaId: string;
  text: string;
  recorded: boolean;
};

/**
 * A new talker sentence inside an existing area.
 *
 * Food and topic write into the lists the family already keeps (nutrition tags,
 * special interests), so the talker and the diaries always mean the same thing.
 * Every other area gets an own sentence row plus its wording, and the recording
 * starts straight away — the same rhythm as renaming an activity.
 */
export async function createTalkPhrase(
  accessToken: string,
  input: { areaId: string; text: string; locale: VoiceLocale; scope: TalkPrefScope },
): Promise<CreatedTalkPhrase> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const areaId = assertArea(input.areaId);
  assertScope(admin, input.scope);
  assertSandboxAllowed(admin.familyId, "ai-spend");
  const locale: VoiceLocale = input.locale === "en" ? "en" : "de";

  const text = normalizeTalkWording(input.text);
  if (!text) throw new Error("talk-wording-invalid");

  const key = phraseKeyFor(text);

  if (areaId === "food") {
    // Food lives in the family's nutrition tags — one source of truth.
    const { error } = await db().from("nutrition_tags").insert({
      family_id: admin.familyId,
      tag_key: key,
      label: text,
      is_custom: true,
      created_by: admin.userId,
      updated_by: admin.userId,
    });
    if (error) throw new Error("talk-phrase-create-failed");
    return { slotKey: `talk.food.${key}`, areaId, text, recorded: false };
  }

  if (areaId === "topic") {
    // The slug is the place key: it survives every later rename of the theme.
    const { talkSlugify } = await import("@elija-os/core/talk/talkDynamic");
    const slug = talkSlugify(text) || key;
    const { error } = await db().from("special_interests").insert({
      family_id: admin.familyId,
      tag: text,
      slug,
      source: "manual",
    });
    // A second theme with the same name would land on the same place — the
    // parents need to hear that instead of a generic failure.
    if (error?.code === "23505") throw new Error("talk-topic-exists");
    if (error) throw new Error("talk-phrase-create-failed");
    return { slotKey: `talk.topic.${slug}`, areaId, text, recorded: false };
  }


  const owner = ownerOf(admin, input.scope);
  const slotKey = talkCustomSlotKey(key);

  const { error: phraseError } = await db().from("talk_custom_phrases").insert({
    family_id: owner,
    area_id: areaId,
    phrase_key: key,
    created_by: admin.userId,
    updated_by: admin.userId,
  });
  if (phraseError) throw new Error("talk-phrase-create-failed");

  const { error: wordingError } = await db().from("talk_phrase_wordings").insert({
    family_id: owner,
    phrase_id: slotKey,
    locale,
    text,
    is_active: true,
    created_by: admin.userId,
  });
  if (wordingError) throw new Error("talk-phrase-create-failed");

  const { ensureTalkSentenceClip } = await import("./voice.server");
  let recorded = false;
  try {
    recorded = Boolean(await ensureTalkSentenceClip(admin.familyId, locale, text));
  } catch (err) {
    console.error("[talkPrefs] record-failed", err instanceof Error ? err.message : err);
  }

  return { slotKey, areaId, text, recorded };
}

/**
 * Remove an own sentence. Only ever the caller's OWN row: a fixed place and a
 * founder standard can never disappear, because a place must not vanish under
 * the child's finger. Recordings and history stay untouched.
 */
export async function deleteTalkPhrase(
  accessToken: string,
  input: { phraseKey: string; scope: TalkPrefScope },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertScope(admin, input.scope);
  assertSandboxAllowed(admin.familyId, "talker-curation");
  const owner = ownerOf(admin, input.scope);

  let query = db()
    .from("talk_custom_phrases")
    .update({ is_deleted: true, deleted_at: new Date().toISOString(), updated_by: admin.userId })
    .eq("phrase_key", input.phraseKey)
    .eq("is_deleted", false);
  query = owner === null ? query.is("family_id", null) : query.eq("family_id", owner);
  const { error } = await query;
  if (error) throw new Error("talk-phrase-delete-failed");
  return { ok: true as const };
}

/** Offer one place in the night talker ("Nachts verfügbar"), or stop offering it. */
export async function setTalkSlotNight(
  accessToken: string,
  input: { slotKey: string; available: boolean; scope: TalkPrefScope },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSlot(input.slotKey);
  assertScope(admin, input.scope);
  if (ownerOf(admin, input.scope) === null) assertSandboxAllowed(admin.familyId, "talker-curation");
  await upsertPref(ownerOf(admin, input.scope), input.slotKey, { night_available: input.available }, admin.userId);
  return { ok: true as const };
}


/** Small tiles for ONE talker category (e.g. food); `false` = shared 2/4 default. */
export async function setTalkAreaCompact(
  accessToken: string,
  input: { areaId: string; compact: boolean },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const areaId = assertArea(input.areaId);
  await upsertPref(admin.familyId, `area.${areaId}`, { compact_tiles: input.compact }, admin.userId);
  return { ok: true as const };
}
