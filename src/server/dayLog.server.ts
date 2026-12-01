import { guessDrink, isDrinkCategory } from "@elija-os/core/dayFeed/foodQuantity";
/**
 * dayLog.server — ONE reader for everything a day recorded about itself.
 *
 * Live view and history read through this function, so the two can never drift
 * apart: same rows, same order, same labels. There is no snapshot table and no
 * copy of the data — a past day costs exactly what it costs today.
 *
 * Sources (all existing tables, only newly anchored to an activity):
 *   nutrition_log_entries   → what was eaten
 *   health_observations     → weight, height, measured values
 *   daily_metric_entries    → sleep, mood, bowel, notes
 *   daily_logbook_entries   → the evening's few sentences
 *   documents_registry      → doctor's letters filed on that day
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { DayLogChip } from "@elija-os/core/dayFeed/logChip";
import { dayLogWindow } from "@elija-os/core/dayFeed/dayWindow";
import { talkDynamicSlotKey } from "@elija-os/core/talk/talkDynamic";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { isChildFoodNote } from "@elija-os/core/autolog/childNote";

const db = () => supabaseAdmin as any;

function numberLabel(value: number | null | undefined, unit: string | null | undefined): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  const rounded = Math.round(value * 100) / 100;
  return unit ? `${rounded} ${unit}` : String(rounded);
}

const SLEEP_KIND_MAP: Record<string, DayLogChip["kind"]> = {
  sleep: "sleep",
  bowel: "bowel",
  notes: "note",
  mood: "note",
};

/**
 * Every log entry of one Elija day for one family, as chips.
 *
 * `foodPictures` maps a talker place key to a signed picture URL; pass the map
 * from `getTalkSymbolMap` so a Pizza entry shows the family's own Pizza photo.
 */
export async function loadDayLogChips(
  familyId: string,
  dayKey: string,
  foodPictures: Record<string, { url: string; altText: string }> = {},
  pulledForwardAt: string | null = null,
): Promise<DayLogChip[]> {
  const client = db();
  const window = dayLogWindow(dayKey, { pulledForwardAt });

  const [nutrition, metrics, observations, logbook, documents, tags] = await Promise.all([
    client
      .from("nutrition_log_entries")
      .select("id, tag_key, amount, unit, notes, created_at, planned_day_item_id")
      .eq("family_id", familyId)
      .eq("log_date", dayKey)
      .eq("is_deleted", false)
      .eq("is_archived", false)
      .limit(200),
    client
      .from("daily_metric_entries")
      .select("id, metric_kind, value_numeric, value_text, created_at, planned_day_item_id")
      .eq("family_id", familyId)
      .eq("entry_date", dayKey)
      .eq("is_deleted", false)
      .eq("is_archived", false)
      .limit(200),
    client
      .from("health_observations")
      .select(
        "id, metric_type_id, value_numeric, value_text, unit, source, observed_at, planned_day_item_id, health_metric_types(key, label, unit)",
      )
      .eq("family_id", familyId)
      .gte("observed_at", window.since)
      .lt("observed_at", window.until)
      .eq("is_deleted", false)
      .eq("is_archived", false)
      .limit(200),
    client
      .from("daily_logbook_entries")
      .select("id, notes, created_at, planned_day_item_id")
      .eq("family_id", familyId)
      .eq("entry_date", dayKey)
      .eq("is_deleted", false)
      .limit(50),
    client
      .from("documents_registry")
      .select("id, title, document_type, created_at, planned_day_item_id")
      .eq("family_id", familyId)
      .eq("document_date", dayKey)
      .eq("is_deleted", false)
      .limit(50),
    client
      .from("nutrition_tags")
      .select("tag_key, label, default_unit, category, grams_per_pack, ml_per_serving")
      .eq("family_id", familyId)
      .eq("is_deleted", false)
      .limit(300),
  ]);

  const labelByTag = new Map<string, string>(
    ((tags.data ?? []) as any[]).map((row) => [row.tag_key as string, (row.label ?? row.tag_key) as string]),
  );

  const drinkTags = new Set<string>(
    ((tags.data ?? []) as any[]).filter((row) => isDrinkCategory(row.category) || (!row.category && guessDrink(row.label))).map((row) => row.tag_key as string),
  );
  const sizeByTag = new Map<string, { g: number | null; ml: number | null }>(
    ((tags.data ?? []) as any[]).map((row) => [row.tag_key as string, { g: row.grams_per_pack == null ? null : Number(row.grams_per_pack), ml: row.ml_per_serving == null ? null : Number(row.ml_per_serving) }]),
  );

  const chips: DayLogChip[] = [];

  for (const row of (nutrition.data ?? []) as any[]) {
    const picture = foodPictures[talkDynamicSlotKey("food", row.tag_key)];
    chips.push({
      id: row.id,
      kind: "food",
      source: "nutrition_log_entries",
      label: labelByTag.get(row.tag_key) ?? row.tag_key,
      value: numberLabel(row.amount, row.unit),
      valueNumeric: row.amount == null ? null : Number(row.amount),
      unit: row.unit ?? null,
      tagKey: row.tag_key,
      isDrink: drinkTags.has(row.tag_key),
      gramsPerPack: sizeByTag.get(row.tag_key)?.g ?? null,
      mlPerServing: sizeByTag.get(row.tag_key)?.ml ?? null,
      imageUrl: picture?.url ?? null,
      createdAt: row.created_at,
      plannedDayItemId: row.planned_day_item_id ?? null,
      fromChild: isChildFoodNote(row.notes),
    });
  }

  for (const row of (metrics.data ?? []) as any[]) {
    const kind = SLEEP_KIND_MAP[row.metric_kind as string];
    if (!kind) continue;
    chips.push({
      id: row.id,
      kind,
      source: "daily_metric_entries",
      label: row.metric_kind,
      value: row.value_text ?? numberLabel(row.value_numeric, null),
      createdAt: row.created_at,
      plannedDayItemId: row.planned_day_item_id ?? null,
    });
  }

  for (const row of (observations.data ?? []) as any[]) {
    const type = row.health_metric_types ?? {};
    const key = (type.key ?? "") as string;
    chips.push({
      id: row.id,
      kind: key.includes("weight") ? "weight" : key.includes("medic") ? "medication" : key.includes("bowel") ? "bowel" : "health",
      source: "health_observations",
      label: (type.label ?? key ?? "").toString() || "—",
      value: row.value_text ?? numberLabel(row.value_numeric, row.unit ?? type.unit ?? null),
      valueNumeric: row.value_numeric ?? null,
      unit: row.unit ?? type.unit ?? null,
      createdAt: row.observed_at,
      plannedDayItemId: row.planned_day_item_id ?? null,
      origin: row.source ?? null,
    });
  }

  for (const row of (logbook.data ?? []) as any[]) {
    if (!row.notes) continue;
    chips.push({
      id: row.id,
      kind: "note",
      source: "daily_logbook_entries",
      label: row.notes,
      createdAt: row.created_at,
      plannedDayItemId: row.planned_day_item_id ?? null,
    });
  }

  for (const row of (documents.data ?? []) as any[]) {
    chips.push({
      id: row.id,
      kind: "document",
      source: "documents_registry",
      label: row.title ?? row.document_type ?? "Dokument",
      createdAt: row.created_at,
      plannedDayItemId: row.planned_day_item_id ?? null,
    });
  }

  return chips.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}
