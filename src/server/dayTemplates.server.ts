/**
 * Phase 9.5 — Day templates (server-only).
 *
 * A `day_template` is a reusable daily routine (e.g. "Standard Monday").
 * It is composed of timed `day_template_blocks` (routine/meal/transition/...)
 * that the agent merges with Google Calendar to compute today's plan.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { aiGatewayFetch, AI_CHAT_URL } from "@/server/aiGateway.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import {
  fetchUpcomingCalendarEvents,
  type CalendarEvent,
} from "./googleCalendar.server";

export type BlockKind =
  | "routine"
  | "meal"
  | "transition"
  | "therapy"
  | "school"
  | "free"
  | "sleep"
  | "other";

export type DayTemplateBlock = {
  id: string;
  templateId: string;
  position: number;
  activityConceptId: string | null;
  startTime: string; // HH:MM
  endTime: string | null;
  title: string;
  notes: string | null;
  blockKind: BlockKind;
};

export type DayType = "standard" | "holiday_home" | "holiday_trip" | "holiday_transit";

export type DayTemplate = {
  id: string;
  familyId: string;
  name: string;
  description: string | null;
  defaultWeekdays: string; // "mon,tue,..."
  dayType: DayType;
  isActive: boolean;
  blocks: DayTemplateBlock[];
};

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

function trimTime(t: string | null | undefined): string {
  return (t ?? "").slice(0, 5);
}

function rowToBlock(row: any): DayTemplateBlock {
  return {
    id: row.id,
    templateId: row.template_id,
    position: row.position,
    activityConceptId: row.activity_concept_id ?? null,
    startTime: trimTime(row.start_time),
    endTime: row.end_time ? trimTime(row.end_time) : null,
    title: row.title,
    notes: row.notes ?? null,
    blockKind: row.block_kind as BlockKind,
  };
}

export async function listDayTemplates(familyId: string): Promise<DayTemplate[]> {
  const client = supabaseAdmin as any;
  const { data: tpls } = await client
    .from("day_templates")
    .select("id, family_id, name, description, default_weekdays, day_type, is_active")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .order("name", { ascending: true });
  const templates = (tpls ?? []) as any[];
  if (!templates.length) return [];

  const ids = templates.map((t) => t.id);
  const { data: blocks } = await client
    .from("day_template_blocks")
    .select("id, template_id, position, activity_concept_id, start_time, end_time, title, notes, block_kind")
    .in("template_id", ids)
    .or("is_deleted.is.null,is_deleted.eq.false")
    .order("position", { ascending: true });
  const blocksByTpl = new Map<string, DayTemplateBlock[]>();
  for (const b of (blocks ?? []) as any[]) {
    const arr = blocksByTpl.get(b.template_id) ?? [];
    arr.push(rowToBlock(b));
    blocksByTpl.set(b.template_id, arr);
  }
  return templates.map((t) => ({
    id: t.id,
    familyId: t.family_id,
    name: t.name,
    description: t.description ?? null,
    defaultWeekdays: t.default_weekdays ?? "",
    dayType: (t.day_type ?? "standard") as DayType,
    isActive: t.is_active,
    blocks: blocksByTpl.get(t.id) ?? [],
  }));
}

export type DayTemplateUpsert = {
  id?: string | null;
  name: string;
  description?: string | null;
  defaultWeekdays?: string;
  isActive?: boolean;
  blocks: Array<{
    startTime: string;
    endTime?: string | null;
    title: string;
    notes?: string | null;
    activityConceptId?: string | null;
    blockKind?: BlockKind;
  }>;
};

export async function upsertDayTemplate(
  accessToken: string,
  input: DayTemplateUpsert,
): Promise<DayTemplate[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  const tplPayload = {
    family_id: admin.familyId,
    name: input.name.trim().slice(0, 80) || "Template",
    description: input.description?.trim()?.slice(0, 1000) || null,
    default_weekdays: input.defaultWeekdays?.trim().toLowerCase() || "",
    is_active: input.isActive ?? true,
    is_deleted: false,
    updated_by: admin.userId,
  };

  let templateId = input.id ?? null;
  if (templateId) {
    const { error } = await client
      .from("day_templates")
      .update(tplPayload)
      .eq("id", templateId)
      .eq("family_id", admin.familyId);
    if (error) throw new Error("day-template-update-failed");
  } else {
    const { data, error } = await client
      .from("day_templates")
      .insert({ ...tplPayload, created_by: admin.userId })
      .select("id")
      .single();
    if (error || !data) throw new Error("day-template-insert-failed");
    templateId = data.id as string;
  }

  // Replace blocks (simple full-rewrite strategy)
  await client.from("day_template_blocks").delete().eq("template_id", templateId);
  const blockRows = input.blocks
    .filter((b) => b.startTime && b.title.trim())
    .slice(0, 40)
    .map((b, idx) => ({
      template_id: templateId,
      family_id: admin.familyId,
      position: idx,
      activity_concept_id: b.activityConceptId || null,
      start_time: b.startTime,
      end_time: b.endTime || null,
      title: b.title.trim().slice(0, 120),
      notes: b.notes?.trim()?.slice(0, 600) || null,
      block_kind: (b.blockKind as BlockKind) ?? "routine",
    }));
  if (blockRows.length) {
    const { error } = await client.from("day_template_blocks").insert(blockRows);
    if (error) throw new Error("day-template-blocks-insert-failed");
  }

  return listDayTemplates(admin.familyId);
}

export async function duplicateDayTemplate(
  accessToken: string,
  id: string,
): Promise<DayTemplate[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  const { data: src, error: srcErr } = await client
    .from("day_templates")
    .select("name, description, default_weekdays, is_active")
    .eq("id", id)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .single();
  if (srcErr || !src) throw new Error("day-template-not-found");

  const { data: blocks } = await client
    .from("day_template_blocks")
    .select("position, activity_concept_id, start_time, end_time, title, notes, block_kind")
    .eq("template_id", id)
    .eq("is_deleted", false)
    .order("position", { ascending: true });

  const { data: inserted, error: insErr } = await client
    .from("day_templates")
    .insert({
      family_id: admin.familyId,
      name: `${src.name} (Copy)`.slice(0, 80),
      description: src.description ?? null,
      default_weekdays: src.default_weekdays ?? "",
      is_active: src.is_active ?? true,
      is_deleted: false,
      created_by: admin.userId,
      updated_by: admin.userId,
    })
    .select("id")
    .single();
  if (insErr || !inserted) throw new Error("day-template-duplicate-failed");

  const newId = inserted.id as string;
  const rows = ((blocks ?? []) as any[]).map((b, idx) => ({
    template_id: newId,
    family_id: admin.familyId,
    position: b.position ?? idx,
    activity_concept_id: b.activity_concept_id ?? null,
    start_time: b.start_time,
    end_time: b.end_time,
    title: b.title,
    notes: b.notes,
    block_kind: b.block_kind ?? "routine",
  }));
  if (rows.length) {
    const { error } = await client.from("day_template_blocks").insert(rows);
    if (error) throw new Error("day-template-duplicate-blocks-failed");
  }

  return listDayTemplates(admin.familyId);
}

export async function deleteDayTemplate(
  accessToken: string,
  id: string,
): Promise<DayTemplate[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { error } = await (supabaseAdmin as any)
    .from("day_templates")
    .update({ is_deleted: true, updated_by: admin.userId })
    .eq("id", id)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("day-template-delete-failed");
  return listDayTemplates(admin.familyId);
}

// ---------------------------------------------------------------------------
// AI Extract — parse free-form pasted text into structured template blocks
// and ground them against the family's activity_concepts catalog.
// ---------------------------------------------------------------------------

export type ExtractedBlock = {
  startTime: string;
  endTime: string | null;
  title: string;
  blockKind: BlockKind;
  notes: string | null;
  conceptId: string | null;
  conceptKey: string | null;
  needsMapping: boolean;
};

export async function extractDayTemplate(
  accessToken: string,
  rawText: string,
): Promise<{ blocks: ExtractedBlock[]; warnings: string[] }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("ai-extract-not-configured");
  const trimmed = rawText.trim().slice(0, 8000);
  if (!trimmed) return { blocks: [], warnings: ["empty-input"] };

  const client = supabaseAdmin as any;
  const { data: concepts } = await client
    .from("activity_concepts")
    .select("id, concept_key, label, tags")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    // Micro-steps never appear as a template block of their own.
    .is("parent_concept_id", null)
    .order("label", { ascending: true });
  const catalog = (concepts ?? []) as Array<{
    id: string;
    concept_key: string;
    label: string;
    tags: string[] | null;
  }>;

  const system = `You are a structured-data extractor for a daily routine planner.
Given a free-form pasted day routine, return a JSON array of timed blocks.
Each block: { "startTime": "HH:MM", "endTime": "HH:MM"|null, "title": string, "blockKind": one of routine|meal|transition|therapy|school|free|sleep|other, "notes": string|null, "conceptId": uuid|null }.
Match each block to an existing activity_concept by id when you are confident; otherwise leave conceptId null.`;
  const user = `RAW_INPUT:\n${trimmed}\n\nAVAILABLE_CONCEPTS (id — label — tags):\n${catalog
    .map((c) => `${c.id} — ${c.label} — ${(c.tags ?? []).join(",")}`)
    .join("\n")}\n\nReturn ONLY the JSON object {"blocks":[...]} with no prose.`;

  const res = await aiGatewayFetch(AI_CHAT_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
    }),
  }, { familyId: admin.familyId, trigger: "user" });
  if (!res.ok) {
    const text = (await res.text()).slice(0, 300);
    throw new Error(`ai-extract-failed: ${res.status} ${text}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content ?? "{}";
  let parsed: { blocks?: unknown[] } = {};
  try {
    parsed = JSON.parse(content);
  } catch {
    return { blocks: [], warnings: ["ai-output-unparseable"] };
  }
  const conceptIndex = new Map(catalog.map((c) => [c.id, c]));
  const validKinds: BlockKind[] = [
    "routine",
    "meal",
    "transition",
    "therapy",
    "school",
    "free",
    "sleep",
    "other",
  ];
  const warnings: string[] = [];
  const blocks: ExtractedBlock[] = (parsed.blocks ?? [])
    .map((raw): ExtractedBlock | null => {
      const r = raw as Record<string, unknown>;
      const startTime = String(r.startTime ?? "").slice(0, 5);
      if (!/^\d{2}:\d{2}$/.test(startTime)) return null;
      const endTimeRaw = r.endTime ? String(r.endTime).slice(0, 5) : null;
      const endTime = endTimeRaw && /^\d{2}:\d{2}$/.test(endTimeRaw) ? endTimeRaw : null;
      const title = String(r.title ?? "").trim().slice(0, 120);
      if (!title) return null;
      const conceptId = r.conceptId ? String(r.conceptId) : null;
      const matched = conceptId ? conceptIndex.get(conceptId) : undefined;
      if (conceptId && !matched) warnings.push(`unknown-concept:${conceptId}`);
      const kindRaw = String(r.blockKind ?? "routine") as BlockKind;
      const blockKind = validKinds.includes(kindRaw) ? kindRaw : "routine";
      return {
        startTime,
        endTime,
        title,
        blockKind,
        notes: r.notes ? String(r.notes).slice(0, 600) : null,
        conceptId: matched?.id ?? null,
        conceptKey: matched?.concept_key ?? null,
        needsMapping: !matched,
      };
    })
    .filter((b): b is ExtractedBlock => b !== null);
  return { blocks, warnings };
}

// ---------------------------------------------------------------------------
// Resolution: pick the right template for a given date and merge with calendar
// ---------------------------------------------------------------------------

function weekdayKeyForDate(date: Date): string {
  return WEEKDAY_KEYS[date.getUTCDay()];
}

export type ResolvedPlanItem = {
  source: "template" | "calendar";
  start: string; // ISO time-of-day HH:MM, or ISO datetime for calendar
  end: string | null;
  title: string;
  blockKind?: BlockKind;
  location?: string | null;
};

/** Returns the active template that matches `date` + `dayType`, or null. */
export async function resolveDayTemplate(
  familyId: string,
  date: Date,
  dayType: DayType = "standard",
): Promise<DayTemplate | null> {
  const templates = await listDayTemplates(familyId);
  if (!templates.length) return null;
  const wd = weekdayKeyForDate(date);
  const typed = templates.filter((t) => t.isActive && t.dayType === dayType);
  const match = typed.find((t) =>
    t.defaultWeekdays.split(",").map((s) => s.trim()).includes(wd),
  );
  if (match) return match;
  // Fallback: any active of that dayType, then any active.
  return typed[0] ?? templates.find((t) => t.isActive) ?? null;
}

/**
 * Fuse template blocks + Google Calendar events into a single timeline for
 * the requested date.
 */
export async function buildTodayPlan(
  familyId: string,
  date: Date,
): Promise<{
  template: DayTemplate | null;
  calendar: CalendarEvent[];
  items: ResolvedPlanItem[];
}> {
  const [template, calendar] = await Promise.all([
    resolveDayTemplate(familyId, date),
    fetchUpcomingCalendarEvents(familyId, { days: 1 }),
  ]);

  const dayStr = date.toISOString().slice(0, 10);
  const calendarToday = calendar.filter((e) => (e.start || "").startsWith(dayStr));

  const items: ResolvedPlanItem[] = [];
  if (template) {
    for (const b of template.blocks) {
      items.push({
        source: "template",
        start: b.startTime,
        end: b.endTime,
        title: b.title,
        blockKind: b.blockKind,
      });
    }
  }
  for (const e of calendarToday) {
    items.push({
      source: "calendar",
      start: e.start,
      end: e.end,
      title: e.title,
      location: e.location,
    });
  }
  items.sort((a, b) => a.start.localeCompare(b.start));
  return { template, calendar: calendarToday, items };
}

export function summarizeTodayPlanForPrompt(
  plan: { template: DayTemplate | null; items: ResolvedPlanItem[] },
): string {
  if (!plan.items.length) return "(no template or calendar items for today)";
  const header = plan.template
    ? `Template: "${plan.template.name}"`
    : "Template: (none — calendar only)";
  const lines = plan.items.map((i) => {
    const tag = i.source === "calendar" ? "[CAL]" : `[${(i.blockKind ?? "block").toUpperCase()}]`;
    const span = i.end ? `${i.start}–${i.end}` : i.start;
    return `- ${span} ${tag} ${i.title}${i.location ? ` @ ${i.location}` : ""}`;
  });
  return `${header}\n${lines.join("\n")}`;
}

export async function listFamilyConceptsForPicker(
  familyId: string,
): Promise<Array<{ id: string; conceptKey: string; label: string; tags: string[] }>> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("activity_concepts")
    .select("id, concept_key, label, tags")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    // Micro-steps never appear in an activity picker.
    .is("parent_concept_id", null)
    .order("label", { ascending: true });
  return ((data ?? []) as Array<{ id: string; concept_key: string; label: string; tags: string[] | null }>).map(
    (r) => ({ id: r.id, conceptKey: r.concept_key, label: r.label, tags: r.tags ?? [] }),
  );
}
