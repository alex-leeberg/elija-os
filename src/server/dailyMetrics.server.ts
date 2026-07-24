/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Multi-admin daily metric logging — server-only helpers.
 *
 * Supports per-admin × day × kind entries for sleep, mood, notes, bowel
 * (in `daily_metric_entries`) plus per-item nutrition entries (in
 * `nutrition_log_entries`). Every upsert returns `shouldPostChatAck`
 * which strictly enforces Rule 2 (web ack only when L1 was sent and not
 * yet acked).
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getAuditSummary } from "./audit.server";
import { recordFamilyEvent } from "./familyEvents.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

export type MetricKind = "sleep" | "mood" | "notes" | "bowel";

const VALID_KINDS = new Set<MetricKind>(["sleep", "mood", "notes", "bowel"]);

export type MetricEntry = {
  id: string;
  metricKind: MetricKind;
  entryDate: string;
  valueNumeric: number | null;
  valueText: string | null;
  metadata: Record<string, any>;
  createdBy: string;
  createdByName: string | null;
  updatedAt: string;
  isArchived: boolean;
};

export type NutritionEntry = {
  id: string;
  logDate: string;
  tagKey: string;
  amount: number | null;
  unit: string | null;
  notes: string | null;
  createdBy: string;
  createdByName: string | null;
  updatedAt: string;
  isArchived: boolean;
};

export type UpsertAckFlags = {
  shouldPostChatAck: boolean;
  shouldSmsAck: boolean;
};

function todayDate() {
  return new Date().toISOString().slice(0, 10);
}

async function resolveDisplayName(userId: string | null | undefined) {
  if (!userId) return null;
  const summary = await getAuditSummary(userId, null);
  return summary.updatedByName;
}

/**
 * Strict Rule 2 enforcement.
 *
 * Returns true ONLY if:
 *   - a daily_reminder_state row exists for (family, today) with level=1
 *     and channel='web' (i.e. the Bear actually posted L1 today), AND
 *   - no daily_reminder_state row exists yet with channel='web_ack' for the
 *     same family/date.
 *
 * On true, this function ALSO writes the `web_ack` claim row so subsequent
 * mutations on the same day return false (one ack per family/day).
 */
async function claimChatAckIfDue(familyId: string, userId: string, date: string) {
  const client = supabaseAdmin as any;

  const { data: l1 } = await client
    .from("daily_reminder_state")
    .select("recipient_user_id")
    .eq("family_id", familyId)
    .eq("target_date", date)
    .eq("level", 1)
    .eq("channel", "web")
    .limit(1)
    .maybeSingle();

  if (!l1) return false;

  const { data: existingAck } = await client
    .from("daily_reminder_state")
    .select("recipient_user_id")
    .eq("family_id", familyId)
    .eq("target_date", date)
    .eq("channel", "web_ack")
    .limit(1)
    .maybeSingle();

  if (existingAck) return false;

  const { error } = await client.from("daily_reminder_state").insert({
    family_id: familyId,
    target_date: date,
    level: 1,
    channel: "web_ack",
    recipient_user_id: userId,
    metadata: { claimed_by: userId, source: "web_app_log" },
  });

  // Race: another concurrent write may have claimed it. Treat unique-violation
  // as "already acked" → return false.
  if (error) return false;
  return true;
}

export async function listDayEntries(
  accessToken: string,
  entryDate: string = todayDate(),
  opts: { includeArchived?: boolean } = {},
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const includeArchived = opts.includeArchived === true;

  let metricsQ = client
    .from("daily_metric_entries")
    .select(
      "id, metric_kind, entry_date, value_numeric, value_text, metadata, created_by, updated_at, is_archived",
    )
    .eq("family_id", admin.familyId)
    .eq("entry_date", entryDate)
    .eq("is_deleted", false)
    .order("updated_at", { ascending: true });
  let nutritionQ = client
    .from("nutrition_log_entries")
    .select("id, log_date, tag_key, amount, unit, notes, created_by, updated_at, is_archived")
    .eq("family_id", admin.familyId)
    .eq("log_date", entryDate)
    .eq("is_deleted", false)
    .order("updated_at", { ascending: true });
  if (!includeArchived) {
    metricsQ = metricsQ.eq("is_archived", false);
    nutritionQ = nutritionQ.eq("is_archived", false);
  }
  const [{ data: metrics }, { data: nutrition }] = await Promise.all([metricsQ, nutritionQ]);

  const userIds = new Set<string>();
  (metrics ?? []).forEach((row: any) => row.created_by && userIds.add(row.created_by));
  (nutrition ?? []).forEach((row: any) => row.created_by && userIds.add(row.created_by));

  const nameMap = new Map<string, string | null>();
  await Promise.all(
    Array.from(userIds).map(async (id) => {
      nameMap.set(id, await resolveDisplayName(id));
    }),
  );

  const metricEntries: MetricEntry[] = (metrics ?? []).map((row: any) => ({
    id: row.id,
    metricKind: row.metric_kind as MetricKind,
    entryDate: row.entry_date,
    valueNumeric: row.value_numeric,
    valueText: row.value_text,
    metadata: (row.metadata ?? {}) as Record<string, any>,
    createdBy: row.created_by,
    createdByName: nameMap.get(row.created_by) ?? null,
    updatedAt: row.updated_at,
    isArchived: !!row.is_archived,
  }));

  const nutritionEntries: NutritionEntry[] = (nutrition ?? []).map((row: any) => ({
    id: row.id,
    logDate: row.log_date,
    tagKey: row.tag_key,
    amount: row.amount,
    unit: row.unit,
    notes: row.notes,
    createdBy: row.created_by,
    createdByName: nameMap.get(row.created_by) ?? null,
    updatedAt: row.updated_at,
    isArchived: !!row.is_archived,
  }));

  // Aggregations per metric kind
  const aggregates: Record<MetricKind, { count: number; avg: number | null }> = {
    sleep: { count: 0, avg: null },
    mood: { count: 0, avg: null },
    notes: { count: 0, avg: null },
    bowel: { count: 0, avg: null },
  };
  for (const kind of VALID_KINDS) {
    const rows = metricEntries.filter((e) => e.metricKind === kind);
    const numerics = rows
      .map((r) => r.valueNumeric)
      .filter((v): v is number => typeof v === "number");
    aggregates[kind] = {
      count: rows.length,
      avg: numerics.length
        ? Math.round((numerics.reduce((s, n) => s + n, 0) / numerics.length) * 100) / 100
        : null,
    };
  }

  return {
    ok: true as const,
    entryDate,
    viewerUserId: admin.userId,
    metricEntries,
    nutritionEntries,
    aggregates,
  };
}

export type UpsertMetricInput = {
  entryDate: string;
  metricKind: MetricKind;
  valueNumeric?: number | null;
  valueText?: string | null;
  metadata?: Record<string, unknown>;
};

export async function upsertMetricEntry(accessToken: string, input: UpsertMetricInput) {
  if (!VALID_KINDS.has(input.metricKind)) throw new Error("invalid-metric-kind");
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  const payload = {
    family_id: admin.familyId,
    entry_date: input.entryDate,
    metric_kind: input.metricKind,
    value_numeric: input.valueNumeric ?? null,
    value_text: input.valueText?.trim() ? input.valueText.trim() : null,
    metadata: input.metadata ?? {},
    created_by: admin.userId,
    updated_by: admin.userId,
    is_deleted: false,
  };

  // Upsert on the unique key (family_id, entry_date, metric_kind, created_by).
  const { data, error } = await client
    .from("daily_metric_entries")
    .upsert(payload, {
      onConflict: "family_id,entry_date,metric_kind,created_by",
    })
    .select("id")
    .single();

  if (error) {
    console.error("[daily-metric-entries] upsert failed", error);
    throw new Error("metric-upsert-failed");
  }

  const ack: UpsertAckFlags = {
    shouldPostChatAck: await claimChatAckIfDue(admin.familyId, admin.userId, input.entryDate),
    shouldSmsAck: false, // Rule 3: web app writes never trigger SMS ack.
  };

  await recordFamilyEvent({
    familyId: admin.familyId,
    eventType: "daily_metric_entry_upserted",
    source: "admin",
    severity: "info",
    relatedId: data?.id ?? null,
    createdBy: admin.userId,
    payload: {
      summary: `${input.metricKind} logged for ${input.entryDate}`,
      metricKind: input.metricKind,
      entryDate: input.entryDate,
      valueNumeric: input.valueNumeric ?? null,
      hasText: Boolean(payload.value_text),
    },
  });

  return { ok: true as const, entryId: data?.id as string, ...ack };
}

export type UpsertNutritionInput = {
  logDate: string;
  tagKey: string;
  amount?: number | null;
  unit?: string | null;
  notes?: string | null;
  /** When provided, updates that specific entry instead of inserting a new one. */
  entryId?: string | null;
};

export async function upsertNutritionEntry(accessToken: string, input: UpsertNutritionInput) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  // Validate tag exists and is active in family.
  const { data: tag } = await client
    .from("nutrition_tags")
    .select("tag_key, default_unit")
    .eq("family_id", admin.familyId)
    .eq("tag_key", input.tagKey)
    .eq("is_active", true)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!tag) throw new Error("nutrition-tag-not-found");

  const payload = {
    family_id: admin.familyId,
    log_date: input.logDate,
    tag_key: input.tagKey,
    amount: typeof input.amount === "number" ? input.amount : null,
    unit: input.unit?.trim() || tag.default_unit || null,
    notes: input.notes?.trim() ? input.notes.trim() : null,
    created_by: admin.userId,
    updated_by: admin.userId,
    is_deleted: false,
  };

  let entryId: string | null = null;
  if (input.entryId) {
    const { data, error } = await client
      .from("nutrition_log_entries")
      .update({
        amount: payload.amount,
        unit: payload.unit,
        notes: payload.notes,
        updated_by: admin.userId,
      })
      .eq("id", input.entryId)
      .eq("family_id", admin.familyId)
      .eq("created_by", admin.userId)
      .select("id")
      .single();
    if (error) {
      console.error("[nutrition-log-entries] update failed", error);
      throw new Error("nutrition-update-failed");
    }
    entryId = data?.id ?? null;
  } else {
    const { data, error } = await client
      .from("nutrition_log_entries")
      .insert(payload)
      .select("id")
      .single();
    if (error) {
      console.error("[nutrition-log-entries] insert failed", error);
      throw new Error("nutrition-insert-failed");
    }
    entryId = data?.id ?? null;
  }

  const ack: UpsertAckFlags = {
    shouldPostChatAck: await claimChatAckIfDue(admin.familyId, admin.userId, input.logDate),
    shouldSmsAck: false,
  };

  await recordFamilyEvent({
    familyId: admin.familyId,
    eventType: "nutrition_log_entry_upserted",
    source: "admin",
    severity: "info",
    relatedId: entryId,
    createdBy: admin.userId,
    payload: {
      summary: `Nutrition (${input.logDate}): ${input.tagKey}${
        payload.amount ? ` ${payload.amount}${payload.unit ?? ""}` : ""
      }`,
      logDate: input.logDate,
      tagKey: input.tagKey,
      amount: payload.amount,
      unit: payload.unit,
    },
  });

  return { ok: true as const, entryId, ...ack };
}

/* ------------------------------------------------------------------ */
/* Archive (soft-hide) helper                                          */
/* ------------------------------------------------------------------ */

export type ArchiveTable =
  | "daily_metric_entries"
  | "nutrition_log_entries"
  | "health_observations";

export async function archiveDailyEntry(
  accessToken: string,
  input: { entryId: string; table: ArchiveTable; archive: boolean },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { error } = await client
    .from(input.table)
    .update({ is_archived: input.archive })
    .eq("id", input.entryId)
    .eq("family_id", admin.familyId);
  if (error) {
    console.error("[daily-entries] archive failed", error);
    throw new Error("archive-failed");
  }
  return { ok: true as const };
}

/* ------------------------------------------------------------------ */
/* Custom nutrition tag creation                                       */
/* ------------------------------------------------------------------ */

export type CreateNutritionTagInput = {
  label: string;
  category?: string | null;
  defaultUnit?: string | null;
};

function slugify(label: string) {
  return label
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export async function createNutritionTag(
  accessToken: string,
  input: CreateNutritionTagInput,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const trimmedLabel = input.label.trim();
  if (!trimmedLabel) throw new Error("label-required");

  const baseKey = slugify(trimmedLabel) || `tag-${Date.now()}`;
  let tagKey = baseKey;
  for (let attempt = 1; attempt < 8; attempt++) {
    const { data: existing } = await client
      .from("nutrition_tags")
      .select("id")
      .eq("family_id", admin.familyId)
      .eq("tag_key", tagKey)
      .maybeSingle();
    if (!existing) break;
    tagKey = `${baseKey}-${attempt + 1}`;
  }

  const payload = {
    family_id: admin.familyId,
    tag_key: tagKey,
    label: trimmedLabel,
    category: input.category?.trim() || null,
    default_unit: input.defaultUnit?.trim() || null,
    is_active: true,
    is_custom: true,
    created_by: admin.userId,
    updated_by: admin.userId,
  };

  const { data, error } = await client
    .from("nutrition_tags")
    .insert(payload)
    .select("id, tag_key, label, category, default_unit")
    .single();
  if (error) {
    console.error("[nutrition_tags] create failed", error);
    throw new Error("nutrition-tag-create-failed");
  }

  await recordFamilyEvent({
    familyId: admin.familyId,
    eventType: "nutrition_tag_created",
    source: "admin",
    severity: "info",
    relatedId: data?.id ?? null,
    createdBy: admin.userId,
    payload: {
      summary: `Custom nutrition tag: ${trimmedLabel}`,
      tagKey,
    },
  });

  return {
    ok: true as const,
    tag: {
      id: data!.id as string,
      tagKey: data!.tag_key as string,
      label: data!.label as string,
      category: (data!.category ?? null) as string | null,
      defaultUnit: (data!.default_unit ?? null) as string | null,
    },
  };
}
