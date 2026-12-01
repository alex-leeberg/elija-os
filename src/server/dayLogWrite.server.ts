import { bowelKeyToStep, bowelStepToKey } from "@elija-os/core/autolog/bowel";
import { guessDrink, isDrinkCategory } from "@elija-os/core/dayFeed/foodQuantity";
/**
 * dayLogWrite.server — answers to the day's questions.
 *
 * Every answer lands in the table that already owns that kind of truth
 * (nutrition, health, metrics, logbook) and carries `planned_day_item_id` so the
 * plan can show it right under the activity it belongs to. No new store, no
 * duplicated data, no snapshot.
 *
 * Rules kept deliberately narrow:
 *   - one row per day, per thing, per anchor → tapping "Pizza" twice never
 *     doubles the food diary; tapping it again takes it back
 *   - deleting is a soft delete, so a parent's correction stays auditable
 *   - a partial answer never overwrites a whole row (PATCH semantics)
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  effectiveAutoLogKind,
  resolveAutoLogPrompt,
  type AutoLogKind,
} from "@elija-os/core/autolog/prompt";
import { dayLogWindow } from "@elija-os/core/dayFeed/dayWindow";
import { sleepScaleToRating } from "@elija-os/core/autolog/sleepToEnergy";
import { planLogbookNoteWrite, type LogbookRowForNote } from "@elija-os/core/autolog/logbookNoteWrite";
import { selectFoodTiles, talkDynamicSlotKey, talkSlugify } from "@elija-os/core/talk/talkDynamic";
import { applySlotPrefs, hiddenSlots, resolveSlotPrefs } from "@elija-os/core/talk/talkSlotPrefs";
import { visibleAutoLogTiles, withHiddenAutoLogTiles } from "@elija-os/core/talk/autoLogTiles";
import { talkMedicineSlotKey } from "@elija-os/core/talk/talkSymbols";


import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { recordFamilyEvent } from "./familyEvents.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import { loadTalkSlotPrefRows } from "./talkPrefs.server";
import { findDayLogbookRow } from "./logbookRow.server";


const db = () => supabaseAdmin as any;

/** A refused write keeps its database reason (e.g. `23505` = row exists) for the event log. */
function writeFailed(error: { code?: string; message?: string } | null | undefined): Error {
  const code = error?.code ? `:${error.code}` : "";
  return new Error(`autolog-write-failed${code}`);
}

/** Where an answer was written — the reader uses the same names. */
export type DayLogSource =
  | "nutrition_log_entries"
  | "health_observations"
  | "daily_metric_entries"
  | "daily_logbook_entries";

export type AutoLogOption = {
  /** Stable key of the tile (nutrition tag key, medication name). */
  key: string;
  label: string;
  /** Talker place key, so the family's own picture can be resolved. */
  slotKey?: string | null;
  /** Food only: this tile is a drink, so the child says "getrunken". */
  isDrink?: boolean;
  /** Parents' "Alle anzeigen" only: the family hid this tile from the child. */
  hidden?: boolean;
};

/** Markers live in core: the card question must never share the talker's
 *  once-per-day marker (that collision refused every second meal). */
export { AUTOLOG_CHILD_NOTE, AUTOLOG_PARENT_NOTE } from "@elija-os/core/autolog/childNote";
import { AUTOLOG_CHILD_NOTE, AUTOLOG_PARENT_NOTE } from "@elija-os/core/autolog/childNote";
import { buildDayLogPatch, type DayLogPatchSource } from "@elija-os/core/autolog/dayLogPatch";
import { decideRepeatableTap } from "@elija-os/core/autolog/toggleDecision";

/** Food keys already answered for this card on this day — the drawer opens with them chosen. */
export async function loadAutoLogAnswers(
  accessToken: string,
  input: { kind: AutoLogKind; dayKey: string; plannedDayItemId: string | null },
): Promise<string[]> {
  if (input.kind !== "food" && input.kind !== "medication") return [];
  const admin = await getVerifiedAdminFamily(accessToken);
  if (input.kind === "medication") {
    const typeId = await metricTypeId(db(), "medication");
    const window = dayLogWindow(input.dayKey);
    let mq = db()
      .from("health_observations")
      .select("value_text")
      .eq("family_id", admin.familyId)
      .eq("metric_type_id", typeId)
      .eq("is_deleted", false)
      .gte("observed_at", window.since)
      .lt("observed_at", window.until);
    mq = input.plannedDayItemId ? mq.eq("planned_day_item_id", input.plannedDayItemId) : mq.is("planned_day_item_id", null);
    const { data: meds } = await mq;
    return Array.from(
      new Set(((meds ?? []) as Array<{ value_text: string | null }>).map((r) => r.value_text).filter((v): v is string => Boolean(v))),
    );
  }
  let q = db()
    .from("nutrition_log_entries")
    .select("tag_key")
    .eq("family_id", admin.familyId)
    .eq("log_date", input.dayKey)
    .eq("is_deleted", false);
  q = input.plannedDayItemId ? q.eq("planned_day_item_id", input.plannedDayItemId) : q.is("planned_day_item_id", null);
  const { data } = await q;
  return Array.from(new Set(((data ?? []) as Array<{ tag_key: string }>).map((r) => r.tag_key)));
}

async function metricTypeId(client: any, key: string): Promise<string> {
  const { data, error } = await client
    .from("health_metric_types")
    .select("id, unit")
    .eq("key", key)
    .order("family_id", { ascending: true, nullsFirst: true })
    .limit(1)
    .maybeSingle();
  if (error || !data) throw new Error(`metric-type-not-found:${key}`);
  return data.id as string;
}

/* ------------------------------------------------------------------ */
/* Tiles for a question                                                */
/* ------------------------------------------------------------------ */

/**
 * The tiles offered for a question, taken from the lists the family already
 * keeps. `full: false` returns the everyday short list, `full: true` the whole
 * cupboard behind the plus icon.
 */
export async function loadAutoLogOptions(
  accessToken: string,
  kind: AutoLogKind,
  options: { full?: boolean } = {},
): Promise<AutoLogOption[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = db();

  /* One talker, one list: the family's curation (hide / order) is applied FIRST
     and the everyday short list is cut afterwards — cutting first would drop a
     visible tile just because a hidden one stood in front of it, which is why
     the question used to offer other food than "Ich möchte essen". */
  const prefs = resolveSlotPrefs(await loadTalkSlotPrefRows(admin.familyId), admin.familyId);

  if (kind === "food") {
    const { data } = await client
      .from("nutrition_tags")
      .select("tag_key, label, category, is_active, is_deleted")
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .limit(300);
    // Same ranking the talker uses, uncapped — the curation decides what stays.
    const tiles = selectFoodTiles((data ?? []) as never, 200).map((tile) => ({
      ...tile,
      slotKey: talkDynamicSlotKey("food", tile.key),
    }));
    const visible = applySlotPrefs(tiles, prefs, (tile) => tile.slotKey);
    const drinkKeys = new Set(
      ((data ?? []) as any[]).filter((row) => isDrinkCategory(row.category) || (!row.category && guessDrink(row.label))).map((row) => row.tag_key as string),
    );
    const keyOf = (tile: { slotKey: string }) => tile.slotKey;
    const list = options.full
      ? withHiddenAutoLogTiles(visible, hiddenSlots(tiles, prefs, keyOf))
      : visibleAutoLogTiles(visible).map((tile) => ({ ...tile, hidden: false }));
    return list.map((tile) => ({
      key: tile.key,
      label: tile.label,
      slotKey: tile.slotKey,
      isDrink: drinkKeys.has(tile.key),
      hidden: tile.hidden,
    }));
  }


  if (kind === "medication") {
    // The family's own vocabulary: whatever was given before, most recent first.
    const typeId = await metricTypeId(client, "medication").catch(() => null);
    if (!typeId) return [];
    const { data } = await client
      .from("health_observations")
      .select("value_text, observed_at")
      .eq("family_id", admin.familyId)
      .eq("metric_type_id", typeId)
      .eq("is_deleted", false)
      .order("observed_at", { ascending: false })
      .limit(200);
    const seen = new Set<string>();
    const all: AutoLogOption[] = [];
    for (const row of (data ?? []) as any[]) {
      const label = (row.value_text ?? "").toString().trim();
      if (!label || seen.has(label.toLowerCase())) continue;
      seen.add(label.toLowerCase());
      all.push({
        key: label,
        label,
        // Medicine is a talker place too, so its picture is curated in exactly
        // the same workbench as every food tile — and hiding it works here too.
        slotKey: talkMedicineSlotKey(talkSlugify(label)),
      });
    }
    const keyOf = (tile: AutoLogOption) => tile.slotKey ?? "";
    const visible = applySlotPrefs(all, prefs, keyOf);
    return options.full
      ? withHiddenAutoLogTiles(visible, hiddenSlots(all, prefs, keyOf))
      : visibleAutoLogTiles(visible);
  }

  return [];
}

/* ------------------------------------------------------------------ */
/* Saving an answer                                                    */
/* ------------------------------------------------------------------ */

export type SaveAutoLogInput = {
  kind: AutoLogKind;
  /** Elija day key the answer belongs to. */
  dayKey: string;
  /** Activity the answer hangs under; null for a free "Brain +" entry. */
  plannedDayItemId?: string | null;
  /** Tile key for food / medication. */
  optionKey?: string | null;
  valueNumeric?: number | null;
  valueText?: string | null;
  /** True when the child answered through the talker. */
  fromChild?: boolean;
  /** What the tap wants. Makes repeated sends harmless; absent = toggle. */
  desired?: "on" | "off" | null;
  /** Moment the live day was pulled forward; that day starts there. */
  pulledForwardAt?: string | null;
  /** The entry a take-back tap removes (the one this drawer just created). */
  entryId?: string | null;
};

export type SaveAutoLogResult = {
  ok: true;
  /** `"on"` when the answer was added, `"off"` when a repeated tap took it back. */
  state: "on" | "off";
  entryId: string | null;
  source: DayLogSource;
};

function observedAtFor(dayKey: string, pulledForwardAt?: string | null): string {
  const now = new Date();
  const window = dayLogWindow(dayKey, { pulledForwardAt });
  // A backfilled day gets the middle of its exact Elija-day window.
  if (now.toISOString() >= window.since && now.toISOString() < window.until) return now.toISOString();
  return new Date((Date.parse(window.since) + Date.parse(window.until)) / 2).toISOString();
}

export async function saveAutoLogAnswer(
  accessToken: string,
  input: SaveAutoLogInput,
): Promise<SaveAutoLogResult> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = db();
  const anchor = input.plannedDayItemId ?? null;
  const note = input.fromChild ? AUTOLOG_CHILD_NOTE : AUTOLOG_PARENT_NOTE;

  const done = async (
    state: "on" | "off",
    entryId: string | null,
    source: DayLogSource,
  ): Promise<SaveAutoLogResult> => {
    await recordFamilyEvent({
      familyId: admin.familyId,
      eventType: state === "on" ? "autolog_answer_added" : "autolog_answer_removed",
      source: input.fromChild ? "kid" : "admin",
      severity: "info",
      relatedId: entryId,
      createdBy: admin.userId,
      payload: {
        summary: `${input.kind} ${state} for ${input.dayKey}`,
        kind: input.kind,
        dayKey: input.dayKey,
        plannedDayItemId: anchor,
        optionKey: input.optionKey ?? null,
      },
    }).catch(() => undefined);
    return { ok: true as const, state, entryId, source };
  };

  /* --- food: a toggle, one row per day + tag ---------------------- */
  if (input.kind === "food") {
    const freeLabel = (input.valueText ?? "").trim();
    const tagKey = (input.optionKey ?? talkSlugify(freeLabel)).trim();
    if (!tagKey) throw new Error("autolog-missing-option");
    let { data: tag } = await client
      .from("nutrition_tags")
      .select("tag_key, default_unit")
      .eq("family_id", admin.familyId)
      .eq("tag_key", tagKey)
      .eq("is_deleted", false)
      .maybeSingle();
    if (!tag && freeLabel) {
      const { data: created, error: createError } = await client
        .from("nutrition_tags")
        .upsert(
          {
            family_id: admin.familyId,
            tag_key: tagKey,
            label: freeLabel,
            is_active: true,
            is_deleted: false,
            is_custom: true,
            created_by: admin.userId,
            updated_by: admin.userId,
          },
          { onConflict: "family_id,tag_key" },
        )
        .select("tag_key, default_unit")
        .single();
      if (createError || !created) throw new Error("nutrition-tag-create-failed");
      tag = created;
    }
    if (!tag) throw new Error("nutrition-tag-not-found");

    /* Repeatable: every tap is a new entry; only the entry this tap made can be taken back. */
    const foodAction = decideRepeatableTap(input.desired, input.entryId);
    if (foodAction === "keep-off") return done("off", null, "nutrition_log_entries");
    if (foodAction === "remove") {
      const { error } = await client
        .from("nutrition_log_entries")
        .update({ is_deleted: true, updated_by: admin.userId })
        .eq("id", input.entryId!)
        .eq("family_id", admin.familyId);
      if (error) throw writeFailed(error);
      return done("off", input.entryId!, "nutrition_log_entries");
    }

    const { data, error } = await client
      .from("nutrition_log_entries")
      .insert({
        family_id: admin.familyId,
        log_date: input.dayKey,
        tag_key: tagKey,
        amount: input.valueNumeric ?? null,
        unit: input.valueNumeric != null ? (tag.default_unit ?? null) : null,
        notes: note,
        planned_day_item_id: anchor,
        created_by: admin.userId,
        updated_by: admin.userId,
      })
      .select("id")
      .single();
    if (error) throw writeFailed(error);
    return done("on", data?.id as string, "nutrition_log_entries");
  }

  /* --- weight / medication / bowel: health observations ----------- */
  if (input.kind === "weight" || input.kind === "medication" || input.kind === "bowel") {
    const key =
      input.kind === "weight" ? "weight" : input.kind === "medication" ? "medication" : "bowel_movement";
    const typeId = await metricTypeId(client, key);
    /* The toilet tiles send a step (1 Pipi, 2 Kaka, 3 beides), not an option
       key — reading only the option key refused every toilet answer. */
    const bowelKey = input.kind === "bowel" ? bowelStepToKey(input.valueNumeric) : null;
    const valueText =
      input.kind === "weight"
        ? null
        : bowelKey ?? ((input.optionKey ?? input.valueText ?? "").toString().trim() || null);
    if (input.kind === "weight" && input.valueNumeric == null) throw new Error("autolog-missing-value");
    if (input.kind !== "weight" && !valueText) throw new Error("autolog-missing-option");

    /* Medication and toilet are repeatable too: a tap only removes the exact
       entry it created a moment ago, never an earlier one. */
    if (input.kind !== "weight") {
      const medAction = decideRepeatableTap(input.desired, input.entryId);
      if (medAction === "keep-off") return done("off", null, "health_observations");
      if (medAction === "remove") {
        const { error } = await client
          .from("health_observations")
          .update({ is_deleted: true, updated_by: admin.userId })
          .eq("id", input.entryId!)
          .eq("family_id", admin.familyId);
        if (error) throw writeFailed(error);
        return done("off", input.entryId!, "health_observations");
      }
    }

    const { data, error } = await client
      .from("health_observations")
      .insert({
        family_id: admin.familyId,
        metric_type_id: typeId,
        source: "manual",
        observed_at: observedAtFor(input.dayKey, input.pulledForwardAt),
        value_numeric: input.kind === "weight" ? input.valueNumeric : bowelKey ? bowelKeyToStep(bowelKey) : null,
        value_text: valueText,
        unit: input.kind === "weight" ? "kg" : null,
        planned_day_item_id: anchor,
        metadata: { origin: note },
        created_by: admin.userId,
        updated_by: admin.userId,
      })
      .select("id")
      .single();
    if (error) throw writeFailed(error);
    return done("on", data?.id as string, "health_observations");
  }

  /* --- sleep: one value per day, feeds the morning energy --------- */
  if (input.kind === "sleep") {
    if (input.valueNumeric == null) throw new Error("autolog-missing-value");
    const { data, error } = await client
      .from("daily_metric_entries")
      .upsert(
        {
          family_id: admin.familyId,
          entry_date: input.dayKey,
          metric_kind: "sleep",
          value_numeric: input.valueNumeric,
          planned_day_item_id: anchor,
          created_by: admin.userId,
          updated_by: admin.userId,
          is_deleted: false,
        },
        { onConflict: "family_id,entry_date,metric_kind,created_by" },
      )
      .select("id")
      .single();
    if (error) throw writeFailed(error);

    /* The morning energy speaks the logbook's 1..5 rating, so the six sleep
     * tiles fold onto it. PATCH semantics: only `sleep_rating` is touched, an
     * existing note or mood of that day stays exactly as it was. */
    const rating = sleepScaleToRating(input.valueNumeric);
    if (rating != null) {
      /* Soft-deleted rows still own the date, so look them up too. */
      const logRow = await findDayLogbookRow(client, admin.familyId, input.dayKey);
      if (logRow?.id) {
        await client
          .from("daily_logbook_entries")
          .update(
            logRow.isDeleted
              ? { sleep_rating: rating, is_deleted: false, notes: null, mood_rating: null, updated_by: admin.userId }
              : { sleep_rating: rating, updated_by: admin.userId },
          )
          .eq("id", logRow.id)
          .eq("family_id", admin.familyId);
      } else {
        await client.from("daily_logbook_entries").insert({
          family_id: admin.familyId,
          entry_date: input.dayKey,
          sleep_rating: rating,
          planned_day_item_id: anchor,
          created_by: admin.userId,
          updated_by: admin.userId,
        });
      }
    }
    return done("on", data?.id as string, "daily_metric_entries");
  }

  /* --- note: a few sentences in the logbook ----------------------- */
  /* One logbook row per family and day — the morning sleep answer usually
   * created it already. The note writes INTO that row (PATCH: notes only),
   * never a second row, which the database refuses. */
  if (!(input.valueText ?? "").trim()) throw new Error("autolog-missing-value");
  const existing = await findDayLogbookRow(client, admin.familyId, input.dayKey);
  const plan = planLogbookNoteWrite(existing, input.valueText);
  if (plan.action === "insert") {
    const { data, error } = await client
      .from("daily_logbook_entries")
      .insert({
        family_id: admin.familyId,
        entry_date: input.dayKey,
        notes: plan.notes,
        planned_day_item_id: anchor,
        created_by: admin.userId,
        updated_by: admin.userId,
      })
      .select("id")
      .single();
    if (error) throw writeFailed(error);
    return done("on", data?.id as string, "daily_logbook_entries");
  }
  const patch: Record<string, unknown> = { notes: plan.notes, updated_by: admin.userId };
  /* A row a parent once deleted comes back clean: its old ratings stay gone. */
  if (plan.action === "revive") Object.assign(patch, { is_deleted: false, sleep_rating: null, mood_rating: null });
  const { error } = await client
    .from("daily_logbook_entries")
    .update(patch)
    .eq("id", plan.id)
    .eq("family_id", admin.familyId);
  if (error) throw writeFailed(error);
  return done("on", plan.id, "daily_logbook_entries");
}

/** The day's single logbook row — soft-deleted ones included, they still own the date. */
/* ------------------------------------------------------------------ */
/* Removing an entry (parents only, with a warning in the UI)          */
/* ------------------------------------------------------------------ */

const REMOVABLE: DayLogSource[] = [
  "nutrition_log_entries",
  "health_observations",
  "daily_metric_entries",
  "daily_logbook_entries",
];

export async function removeDayLogEntry(
  accessToken: string,
  input: { source: DayLogSource; entryId: string },
): Promise<{ ok: true }> {
  if (!REMOVABLE.includes(input.source)) throw new Error("invalid-day-log-source");
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = db();

  /* The logbook row is the WHOLE day (sleep, mood, note). Removing the note
   * chip clears only the note — deleting the row took the morning sleep with it
   * and then blocked every later note of that day. */
  const removal =
    input.source === "daily_logbook_entries"
      ? { notes: null, updated_by: admin.userId }
      : { is_deleted: true, updated_by: admin.userId };
  const { error } = await client
    .from(input.source)
    .update(removal)
    .eq("id", input.entryId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("day-log-delete-failed");

  await recordFamilyEvent({
    familyId: admin.familyId,
    eventType: "day_log_entry_deleted",
    source: "admin",
    severity: "notable",
    relatedId: input.entryId,
    createdBy: admin.userId,
    payload: { summary: `deleted ${input.source} entry`, source: input.source },
  }).catch(() => undefined);

  return { ok: true as const };
}

/**
 * Which question belongs to a planned item — resolved on the server so neither
 * the kid view nor the parent view has to carry the concept catalogue around.
 *
 * Returns `null` whenever the family switched auto-log off, the concept has it
 * switched off, or the concept simply asks nothing.
 */
export async function resolveAutoLogForItem(
  accessToken: string,
  plannedDayItemId: string,
): Promise<{
  kind: AutoLogKind | null;
  label: string | null;
  /** Family default: does the parent drawer start with the talker voice on? */
  voiceDefault: boolean;
  /** Family default: how long the drawer waits before it closes itself. */
  idleCloseSeconds: number;
}> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data: settings } = await supabaseAdmin
    .from("family_settings")
    .select("autolog_enabled, autolog_voice_default, autolog_idle_close_seconds")
    .eq("family_id", admin.familyId)
    .maybeSingle();
  const voiceDefault = settings?.autolog_voice_default ?? false;
  const idleCloseSeconds = Number(settings?.autolog_idle_close_seconds ?? 18) || 18;
  const off = { kind: null, label: null, voiceDefault, idleCloseSeconds };
  if (settings && settings.autolog_enabled === false) return off;

  const { data: item } = await supabaseAdmin
    .from("planned_day_items")
    .select("id, label, activity_concept_id")
    .eq("id", plannedDayItemId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (!item?.activity_concept_id) return { ...off, label: item?.label ?? null };

  const { data: concept } = await supabaseAdmin
    .from("activity_concepts")
    .select("concept_key, autolog_kind, autolog_enabled")
    .eq("id", item.activity_concept_id)
    .maybeSingle();

  // A family that never decided inherits the founder's curated default from the
  // shared vocabulary — that is how "almost every meal asks" reaches everyone.
  let registryDefault: string | null = null;
  if (concept?.concept_key) {
    const { data: registry } = await supabaseAdmin
      .from("concept_registry")
      .select("default_autolog_kind")
      .eq("concept_key", concept.concept_key as string)
      .is("retired_at", null)
      .maybeSingle();
    registryDefault = (registry?.default_autolog_kind as string | null) ?? null;
  }

  const prompt = resolveAutoLogPrompt(
    {
      autologKind: effectiveAutoLogKind(
        (concept?.autolog_kind as string | null) ?? null,
        registryDefault,
      ),
      autologEnabled: concept?.autolog_enabled ?? true,
    },
    { autologEnabled: settings?.autolog_enabled ?? true },
  );
  return { ...off, kind: prompt?.kind ?? null, label: item.label ?? null };
}

/* ------------------------------------------------------------------ */
/* Correcting an entry (parents, from the pill's detail drawer)        */
/* ------------------------------------------------------------------ */

export type UpdateDayLogInput = {
  source: DayLogSource;
  entryId: string;
  /** Amount / measured value. `undefined` keeps the stored value, `null` clears it. */
  valueNumeric?: number | null;
  /** Free text: medication name, bowel note, logbook sentences. */
  valueText?: string | null;
  /** Nutrition only: explicit unit for this entry. */
  unit?: "Stück" | "Packung" | "g" | "Glas" | "ml" | null;
  /** Nutrition only: make this unit the family's default for this food. */
  rememberUnit?: boolean;
  /** Nutrition only: serving size stored on the food (grams per pack / ml per glass). */
  servingSize?: { gramsPerPack?: number | null; mlPerServing?: number | null };
};

/**
 * PATCH-only correction: whatever the drawer did not send stays untouched.
 * Deliberately never writes `notes` on a nutrition row — that column carries the
 * origin marker that tells the plan whether the child said it.
 */
export async function updateDayLogEntry(
  accessToken: string,
  input: UpdateDayLogInput,
): Promise<{ ok: true }> {
  if (!REMOVABLE.includes(input.source)) throw new Error("invalid-day-log-source");
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = db();
  const patch: Record<string, unknown> = { updated_by: admin.userId, ...buildDayLogPatch(input.source as DayLogPatchSource, input) };
  if (Object.keys(patch).length === 1) return { ok: true as const };

  const { data: row, error } = await client
    .from(input.source)
    .update(patch)
    .eq("id", input.entryId)
    .eq("family_id", admin.familyId)
    .select("id")
    .maybeSingle();
  if (error || !row) throw new Error("day-log-update-failed");

  if (input.source === "nutrition_log_entries" && input.servingSize) {
    const sizePatch: Record<string, unknown> = { updated_by: admin.userId };
    if (input.servingSize.gramsPerPack !== undefined) sizePatch["grams_per_pack"] = input.servingSize.gramsPerPack;
    if (input.servingSize.mlPerServing !== undefined) sizePatch["ml_per_serving"] = input.servingSize.mlPerServing;
    const { data: entry } = await client
      .from("nutrition_log_entries")
      .select("tag_key")
      .eq("id", input.entryId)
      .eq("family_id", admin.familyId)
      .maybeSingle();
    if (entry?.tag_key && Object.keys(sizePatch).length > 1) {
      await client.from("nutrition_tags").update(sizePatch).eq("family_id", admin.familyId).eq("tag_key", entry.tag_key);
    }
  }

  if (input.source === "nutrition_log_entries" && input.rememberUnit === true && input.unit) {
    const { data: nutrition } = await client
      .from("nutrition_log_entries")
      .select("tag_key")
      .eq("id", input.entryId)
      .eq("family_id", admin.familyId)
      .maybeSingle();
    if (nutrition?.tag_key) {
      await client
        .from("nutrition_tags")
        .update({ default_unit: input.unit, updated_by: admin.userId })
        .eq("family_id", admin.familyId)
        .eq("tag_key", nutrition.tag_key)
        .eq("is_deleted", false);
    }
  }

  /* A corrected sleep answer must move the morning energy with it, otherwise the
   * day would show one number and the ledger another. PATCH semantics again:
   * only `sleep_rating` is touched. */
  if (input.source === "daily_metric_entries" && input.valueNumeric != null) {
    const { data: metric } = await client
      .from("daily_metric_entries")
      .select("entry_date, metric_kind")
      .eq("id", input.entryId)
      .eq("family_id", admin.familyId)
      .maybeSingle();
    if (metric?.metric_kind === "sleep") {
      const rating = sleepScaleToRating(input.valueNumeric);
      if (rating != null) {
        await client
          .from("daily_logbook_entries")
          .update({ sleep_rating: rating, updated_by: admin.userId })
          .eq("family_id", admin.familyId)
          .eq("entry_date", metric.entry_date)
          .eq("is_deleted", false);
      }
    }
  }

  await recordFamilyEvent({
    familyId: admin.familyId,
    eventType: "day_log_entry_updated",
    source: "admin",
    severity: "info",
    relatedId: input.entryId,
    createdBy: admin.userId,
    payload: { summary: `corrected ${input.source} entry`, source: input.source },
  }).catch(() => undefined);

  return { ok: true as const };
}

/** Remember on a chat message which day-log entry it created (null clears), so the pill stays green across reloads and devices. */
export async function linkMessageLoggedEntry(familyId: string, messageId: string, entryId: string | null): Promise<void> {
  const client = db();
  const { data: row } = await client.from("agent_notifications").select("id, metadata").eq("id", messageId).eq("family_id", familyId).maybeSingle();
  if (!row?.id) return;
  const metadata = { ...((row.metadata ?? {}) as Record<string, unknown>) };
  metadata["logged_food_entry_id"] = entryId;
  await client.from("agent_notifications").update({ metadata }).eq("id", messageId).eq("family_id", familyId);
}
