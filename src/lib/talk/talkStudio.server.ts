import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "@/server/plannerSync.server";
import { assertSandboxAllowed } from "@/server/demoSandbox.server";
import { listTalkSymbols } from "@/server/talkSymbols.server";
import { listTalkWordings } from "@/server/talkWording.server";
import { normalizeTalkWording } from "@elija-os/core/talk/talkWording";
import { isTalkSlotKey } from "@elija-os/core/talk/talkSymbols";
import { resolveSlotPrefs } from "@elija-os/core/talk/talkSlotPrefs";
import { loadTalkSlotPrefRows } from "@/server/talkPrefs.server";
import { startTalkThemeBatch, getTalkThemeBatchStatus } from "@/server/symbolBatch.server";
import type { z } from "zod";
import type { StudioSave } from "./talkStudio.functions";

type Base = { accessToken: string; slotKey: string; scope: "family" | "global"; locale: "de" | "en" };
const draftKey = /^talk\.custom\.studio-[a-f0-9]{32}$/;
export async function authorizeStudio(input: Base) {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  if (input.scope === "global" && !admin.isFounder) throw new Error("talk-standard-founder-required");
  if (!isTalkSlotKey(input.slotKey)) throw new Error("talk-slot-unknown");
  const state = await listTalkSymbols(input.accessToken);
  const entry = state.entries.find((e) => e.key === input.slotKey);
  if (!entry && !draftKey.test(input.slotKey)) throw new Error("talk-slot-unknown");
  if (entry?.kind === "area" || entry?.kind === "pause") throw new Error("talk-slot-not-sentence");
  return { admin, state, entry };
}
export async function getTalkStudio(input: Base & { fallbackText?: string | null }) {
  const { admin, state, entry } = await authorizeStudio(input);
  const [wording, rows] = await Promise.all([
    listTalkWordings(input.accessToken, { phraseId: input.slotKey, locale: input.locale, fallbackText: input.fallbackText ?? entry?.label ?? null }),
    loadTalkSlotPrefRows(admin.familyId),
  ]);
  const pref = resolveSlotPrefs(rows, admin.familyId).get(input.slotKey);
  let picturesQuery = supabaseAdmin.from("talk_symbol_assets").select("symbol_set_id,storage_path").eq("symbol_key", input.slotKey).eq("is_deleted", false);
  picturesQuery = input.scope === "global" ? picturesQuery.is("family_id", null) : picturesQuery.eq("family_id", admin.familyId);
  const { data: pictures } = await picturesQuery;
  const draftPictures = Object.fromEntries(await Promise.all((pictures ?? []).map(async (picture) => {
    const { data: url } = await supabaseAdmin.storage.from("symbol-assets").createSignedUrl(picture.storage_path, 3600);
    return [picture.symbol_set_id ?? "all", url?.signedUrl ?? null];
  })));
  return { state, entry: entry ?? null, wording, pref: pref ?? null, draftPictures };
}
export async function saveTalkStudio(input: z.infer<typeof StudioSave>) {
  const { admin, entry } = await authorizeStudio(input);
  assertSandboxAllowed(admin.familyId, "talker-curation");
  const text = normalizeTalkWording(input.text);
  if (!text) throw new Error("talk-wording-invalid");
  const owner = input.scope === "global" ? null : admin.familyId;
  const isNew = draftKey.test(input.slotKey);
  const phraseKey = input.slotKey.startsWith("talk.custom.") ? input.slotKey.slice(12) : null;
  // A fixed or list-backed phrase keeps its place; moving it would fork the diary.
  const areaId = entry && entry.kind !== "custom" ? entry.areaId : input.areaId;
  const { error } = await supabaseAdmin.rpc("save_talk_studio", {
    _owner: owner as string, _actor: admin.userId, _slot: input.slotKey,
    _phrase_key: phraseKey as string, _area: areaId, _locale: input.locale,
    _text: text, _label: input.label.trim(), _night: input.night,
    _energy: input.energy, _publish: input.publish,
  });
  if (error) throw new Error(`talk-studio-save-failed: ${error.message}`);
  if (isNew && input.duplicateFrom && input.duplicateFrom !== input.slotKey) {
    // Copy references, not files or recordings. Family overrides beat standards.
    const { entry: source } = await authorizeStudio({ ...input, slotKey: input.duplicateFrom });
    if (source) {
      for (const [theme, picture] of Object.entries(source.themePictures)) {
        const path = picture.familyPath ?? picture.globalPath;
        if (!path) continue;
        let alreadyQuery = supabaseAdmin.from("talk_symbol_assets").select("id").eq("symbol_key", input.slotKey).eq("is_deleted", false);
        alreadyQuery = owner === null ? alreadyQuery.is("family_id", null) : alreadyQuery.eq("family_id", owner);
        alreadyQuery = theme === "all" ? alreadyQuery.is("symbol_set_id", null) : alreadyQuery.eq("symbol_set_id", theme);
        const { data: already } = await alreadyQuery.limit(1);
        if (already?.length) continue;
        const { error: copyError } = await supabaseAdmin.rpc("talk_symbol_upsert", {
          _family_id: owner as string, _symbol_key: input.slotKey,
          _symbol_set_id: (theme === "all" ? null : theme) as string,
          _storage_path: path, _alt_text: source.altText ?? input.label,
          _metadata: { source: "studio_duplicate", source_slot: source.key }, _actor: admin.userId,
        });
        if (copyError) throw new Error("talk-studio-copy-failed");
      }
    }
  }
  return { slotKey: input.slotKey, published: input.publish };
}
export async function discardTalkStudio(input: Base) {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  if (!draftKey.test(input.slotKey)) return { ok: true };
  const { data: draft } = await supabaseAdmin.from("talk_custom_phrases").select("id").eq("family_id", admin.familyId).eq("phrase_key", input.slotKey.slice(12)).eq("is_draft", true).maybeSingle();
  if (!draft) return { ok: true };
  const { error: cancelError } = await supabaseAdmin.from("symbol_batch_jobs").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("family_id", admin.familyId).contains("talk_payload", { slotKey: input.slotKey }).in("status", ["running", "paused"]);
  if (cancelError) throw new Error("talk-studio-discard-failed");
  // Never remove a published sentence, even after a lost response or reload.
  const { error } = await supabaseAdmin.from("talk_custom_phrases").update({ is_deleted: true, updated_by: admin.userId }).eq("family_id", admin.familyId).eq("phrase_key", input.slotKey.slice(12)).eq("is_draft", true);
  if (error) throw new Error("talk-studio-discard-failed");
  await Promise.all([
    supabaseAdmin.from("talk_symbol_assets").update({ is_deleted: true }).eq("family_id", admin.familyId).eq("symbol_key", input.slotKey).eq("is_deleted", false),
    supabaseAdmin.from("talk_slot_prefs").delete().eq("family_id", admin.familyId).eq("slot_key", input.slotKey),
    supabaseAdmin.from("talk_phrase_wordings").delete().eq("family_id", admin.familyId).eq("phrase_id", input.slotKey),
  ]);
  return { ok: true };
}
export async function talkStudioBatch(input: Base & { setIds: string[]; description: string; modelKey: string; start: boolean }) {
  const { admin, state } = await authorizeStudio(input);
  const ids = [...new Set(input.setIds)];
  if (ids.some((id) => !state.themes.some((theme) => theme.setId === id && (theme.designType === "photo" || theme.designPrompt)))) throw new Error("talk-theme-invalid");
  return input.start
    ? startTalkThemeBatch(admin, { ...input, setIds: ids })
    : getTalkThemeBatchStatus(admin, { ...input, setIds: ids });
}
