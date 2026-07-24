import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getAuditSummary, type AuditSummary } from "./audit.server";
import { recordFamilyEvent } from "./familyEvents.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

export type DailyLogbookEntry = {
  id: string | null;
  entryDate: string;
  sleepRating: number | null;
  moodRating: number | null;
  notes: string;
  audit: AuditSummary;
};

export type NutritionTag = {
  id: string;
  tagKey: string;
  label: string;
  category: string | null;
  defaultUnit?: string | null;
};

export type NutritionLog = {
  id: string | null;
  logDate: string;
  tagKeys: string[];
  audit: AuditSummary;
};

const DEFAULT_NUTRITION_TAGS = [
  { tag_key: "nutrini-sonde", label: "Nutrini Sonde", category: "Sonde" },
  { tag_key: "loewenzahn", label: "Löwenzahn", category: "Oral" },
  { tag_key: "wasser", label: "Wasser", category: "Getränk" },
  { tag_key: "tee", label: "Tee", category: "Getränk" },
];

function dateOffset(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

async function mapLogbookEntry(
  row: {
    id: string;
    entry_date: string;
    sleep_rating: number | null;
    mood_rating: number | null;
    notes: string | null;
    updated_by: string | null;
    updated_at: string | null;
  } | null,
): Promise<DailyLogbookEntry> {
  return {
    id: row?.id ?? null,
    entryDate: row?.entry_date ?? dateOffset(0),
    sleepRating: row?.sleep_rating ?? null,
    moodRating: row?.mood_rating ?? null,
    notes: row?.notes ?? "",
    audit: await getAuditSummary(row?.updated_by, row?.updated_at),
  };
}

async function ensureNutritionTags(familyId: string, userId: string) {
  const { data: existing } = await supabaseAdmin
    .from("nutrition_tags")
    .select("id")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .limit(1);

  if (existing?.length) return;

  await supabaseAdmin.from("nutrition_tags").insert(
    DEFAULT_NUTRITION_TAGS.map((tag) => ({
      family_id: familyId,
      tag_key: tag.tag_key,
      label: tag.label,
      category: tag.category,
      created_by: userId,
      updated_by: userId,
    })),
  );
}

export async function getDailyLogbookState(accessToken: string, entryDate = dateOffset(0)) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data } = await supabaseAdmin
    .from("daily_logbook_entries")
    .select("id, entry_date, sleep_rating, mood_rating, notes, updated_by, updated_at")
    .eq("family_id", admin.familyId)
    .eq("entry_date", entryDate)
    .eq("is_deleted", false)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return { ok: true, entry: await mapLogbookEntry(data) };
}

export async function saveDailyLogbookEntry(
  accessToken: string,
  input: { entryDate: string; sleepRating: number; moodRating: number; notes: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data: existing } = await supabaseAdmin
    .from("daily_logbook_entries")
    .select("id")
    .eq("family_id", admin.familyId)
    .eq("entry_date", input.entryDate)
    .eq("is_deleted", false)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const payload = {
    family_id: admin.familyId,
    entry_date: input.entryDate,
    sleep_rating: input.sleepRating,
    mood_rating: input.moodRating,
    notes: input.notes.trim() || null,
    updated_by: admin.userId,
  };

  let isNew = false;
  if (existing?.id) {
    const { error } = await supabaseAdmin
      .from("daily_logbook_entries")
      .update(payload)
      .eq("id", existing.id)
      .eq("family_id", admin.familyId);
    if (error) throw new Error("logbook-update-failed");
  } else {
    isNew = true;
    const { error } = await supabaseAdmin.from("daily_logbook_entries").insert({
      ...payload,
      created_by: admin.userId,
    });
    if (error) throw new Error("logbook-create-failed");
  }

  const trimmedNote = (input.notes ?? "").trim();
  const noteSnippet = trimmedNote.length > 80 ? `${trimmedNote.slice(0, 77)}…` : trimmedNote;
  const summary = noteSnippet
    ? `Logbook (${input.entryDate}): ${noteSnippet}`
    : `Logbook entry ${isNew ? "added" : "updated"} for ${input.entryDate} (sleep ${input.sleepRating}/5, mood ${input.moodRating}/5)`;

  await recordFamilyEvent({
    familyId: admin.familyId,
    eventType: isNew ? "logbook_entry_created" : "logbook_entry_updated",
    source: "admin",
    severity: "info",
    relatedId: existing?.id ?? null,
    createdBy: admin.userId,
    occurredAt: new Date().toISOString(),
    payload: {
      summary,
      entryDate: input.entryDate,
      sleepRating: input.sleepRating,
      moodRating: input.moodRating,
      hasNote: trimmedNote.length > 0,
    },
  });

  return getDailyLogbookState(accessToken, input.entryDate);
}

export async function getNutritionLoggerState(accessToken: string, logDate = dateOffset(0)) {
  const admin = await getVerifiedAdminFamily(accessToken);
  await ensureNutritionTags(admin.familyId, admin.userId);

  const yesterday = dateOffset(-1);
  const [{ data: tags }, { data: today }, { data: previous }] = await Promise.all([
    supabaseAdmin
      .from("nutrition_tags")
      .select("id, tag_key, label, category, default_unit")
      .eq("family_id", admin.familyId)
      .eq("is_active", true)
      .eq("is_deleted", false)
      .order("category", { ascending: true })
      .order("label", { ascending: true }),
    supabaseAdmin
      .from("nutrition_logs")
      .select("id, log_date, tag_keys, updated_by, updated_at")
      .eq("family_id", admin.familyId)
      .eq("log_date", logDate)
      .eq("is_deleted", false)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from("nutrition_logs")
      .select("id, log_date, tag_keys")
      .eq("family_id", admin.familyId)
      .eq("log_date", yesterday)
      .eq("is_deleted", false)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return {
    ok: true,
    tags: (tags ?? []).map((tag: any) => ({
      id: tag.id,
      tagKey: tag.tag_key,
      label: tag.label,
      category: tag.category,
      defaultUnit: tag.default_unit ?? null,
    })) as NutritionTag[],
    today: {
      id: today?.id ?? null,
      logDate,
      tagKeys: today?.tag_keys ?? previous?.tag_keys ?? [],
      audit: await getAuditSummary(today?.updated_by, today?.updated_at),
    } satisfies NutritionLog,
    prefilledFromYesterday: !today && Boolean(previous?.tag_keys?.length),
  };
}

export async function saveNutritionLog(
  accessToken: string,
  input: { logDate: string; tagKeys: string[] },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const allowedKeys = await supabaseAdmin
    .from("nutrition_tags")
    .select("tag_key")
    .eq("family_id", admin.familyId)
    .eq("is_active", true)
    .eq("is_deleted", false);
  const allowed = new Set((allowedKeys.data ?? []).map((tag) => tag.tag_key));
  const tagKeys = [...new Set(input.tagKeys)].filter((key) => allowed.has(key));

  const { data: existing } = await supabaseAdmin
    .from("nutrition_logs")
    .select("id")
    .eq("family_id", admin.familyId)
    .eq("log_date", input.logDate)
    .eq("is_deleted", false)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const payload = {
    family_id: admin.familyId,
    log_date: input.logDate,
    tag_keys: tagKeys,
    updated_by: admin.userId,
  };

  let isNew = false;
  if (existing?.id) {
    const { error } = await supabaseAdmin
      .from("nutrition_logs")
      .update(payload)
      .eq("id", existing.id)
      .eq("family_id", admin.familyId);
    if (error) throw new Error("nutrition-log-update-failed");
  } else {
    isNew = true;
    const { error } = await supabaseAdmin.from("nutrition_logs").insert({
      ...payload,
      created_by: admin.userId,
    });
    if (error) throw new Error("nutrition-log-create-failed");
  }

  const summary =
    tagKeys.length === 0
      ? `Nutrition cleared for ${input.logDate}`
      : `Nutrition (${input.logDate}): ${tagKeys.join(", ")}`;

  await recordFamilyEvent({
    familyId: admin.familyId,
    eventType: isNew ? "nutrition_log_created" : "nutrition_log_updated",
    source: "admin",
    severity: "info",
    relatedId: existing?.id ?? null,
    createdBy: admin.userId,
    payload: {
      summary,
      logDate: input.logDate,
      tagKeys,
    },
  });

  return getNutritionLoggerState(accessToken, input.logDate);
}
