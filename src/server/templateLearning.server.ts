/**
 * Template learning — server side of `@elija-os/core/planner/templateLearning`.
 *
 * Once per Elija day (rolling-horizon cron or the first admin page load) the
 * bear looks at the days a family really lived, turns uncovered archetypes
 * (weekday + day type) into day templates, and prepares tomorrow and the day
 * after with the best fitting template. Every bear-prepared day carries a
 * `planned_days.metadata.template_pick` note so the parent sees why.
 *
 * Settings live in `family_settings.metadata.template_learning` (PATCH-merged,
 * never a full overwrite): `{ enabled, last_run_on }`. Default: on.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { elijaDayKey } from "@/lib/time/berlinNow";
import { addDaysIso } from "@/lib/planner/today";
import { DEMO_MASTER_FAMILY_ID, DEMO_SANDBOX_FAMILY_ID } from "@/lib/demo/sandboxPolicy";
import { isDayUntouchedByParent } from "@elija-os/core/planner/autoUpdateDayRefresh";
import {
  LEARNING_RULES,
  WEEKDAYS,
  archetypeKey,
  blockedArchetypes,
  dayKindFor,
  judgeLivedDay,
  learnedTemplateName,
  livedSteps,
  mayRepickDay,
  parseWeekdays,
  planTemplateLearning,
  rankTemplatesForDay,
  readTemplatePickNote,
  rowsEditedAfterPick,
  shouldShowTemplatePickNote,
  weekdayOf,
  writeTemplatePickNote,
  type DayKind,
  type DayTemplatePickNote,
  type LearningDay,
  type LivedRow,
  type WeekdayKey,
} from "@elija-os/core/planner/templateLearning";

import { applyTemplateHardOverwriteAsService } from "./dayPlanCore.server";
import {
  getFirstFamilyAdminUserId,
  resolveDayTypeForDate,
  resolveTemplatePickForDate,
  type ResolvedTemplatePick,
} from "./planner/dayResolver.server";
import type { DayType } from "./dayTemplates.server";

const DEMO_FAMILIES = new Set([DEMO_MASTER_FAMILY_ID, DEMO_SANDBOX_FAMILY_ID]);

// ─── Settings ────────────────────────────────────────────────────────────────

type LearningSettings = { enabled: boolean; lastRunOn: string | null };

function readSettings(metadata: unknown): LearningSettings {
  const m = (
    metadata as { template_learning?: { enabled?: unknown; last_run_on?: unknown } } | null
  )?.template_learning;
  return {
    enabled: m?.enabled !== false,
    lastRunOn: typeof m?.last_run_on === "string" ? m.last_run_on : null,
  };
}

function mergeSettings(
  metadata: unknown,
  patch: Partial<{ enabled: boolean; last_run_on: string | null }>,
): Record<string, unknown> {
  const base =
    metadata && typeof metadata === "object" ? { ...(metadata as Record<string, unknown>) } : {};
  const prev = (
    base.template_learning && typeof base.template_learning === "object"
      ? base.template_learning
      : {}
  ) as Record<string, unknown>;
  base.template_learning = { ...prev, ...patch };
  return base;
}

async function loadSettingsRow(familyId: string) {
  const { data } = await (supabaseAdmin as any)
    .from("family_settings")
    .select("metadata, updated_at, system_output_language, proactive_prep_enabled")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  return data as {
    metadata: unknown;
    updated_at: string;
    system_output_language: string | null;
    proactive_prep_enabled: boolean | null;
  } | null;
}

export async function setTemplateLearningEnabled(
  familyId: string,
  enabled: boolean,
): Promise<void> {
  // Same optimistic guard as the daily claim: the metadata JSON is shared with
  // other settings, so a concurrent save is re-read and merged, never lost.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const row = await loadSettingsRow(familyId);
    if (!row) throw new Error("family-settings-missing");
    const { data, error } = await (supabaseAdmin as any)
      .from("family_settings")
      .update({
        metadata: mergeSettings(row.metadata, { enabled }),
        updated_at: new Date().toISOString(),
      })
      .eq("family_id", familyId)
      .eq("is_deleted", false)
      .eq("updated_at", row.updated_at)
      .select("family_id");
    if (error) throw new Error(`template-learning-toggle-failed:${error.message}`);
    if (data?.length) return;
  }
  throw new Error("template-learning-toggle-conflict");
}

// ─── Loading lived days ──────────────────────────────────────────────────────

const ITEM_COLUMNS =
  "id, planned_day_id, position, parent_item_id, is_routine, is_deleted, deletion_reason, completed_at, child_vetoed_at, source, metadata, activity_concept_id, concept_key, label, symbol, day_segment, min_duration_seconds, estimated_duration_minutes, start_time, start_time_is_fixed, energy_delta";

type DbRow = LivedRow & { raw: any };

function toLivedRow(r: any): DbRow {
  return {
    id: r.id,
    position: Number(r.position ?? 0),
    parentItemId: r.parent_item_id ?? null,
    isRoutine: Boolean(r.is_routine),
    isDeleted: Boolean(r.is_deleted),
    completedAt: r.completed_at ?? null,
    childVetoedAt: r.child_vetoed_at ?? null,
    source: r.source ?? null,
    carriedFromNight: Boolean(r.metadata?.carried_from_night),
    raw: r,
  };
}

async function loadDaysWithRows(
  familyId: string,
  fromDate: string,
  toDateExclusive: string,
): Promise<LearningDay<DbRow>[]> {
  const client = supabaseAdmin as any;
  const { data: days } = await client
    .from("planned_days")
    .select("id, plan_date, day_type")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .gte("plan_date", fromDate)
    .lt("plan_date", toDateExclusive);
  const dayRows = (days ?? []) as Array<{ id: string; plan_date: string; day_type: string | null }>;
  if (!dayRows.length) return [];
  const rows: any[] = [];
  const ids = dayRows.map((d) => d.id);
  for (let offset = 0; ; offset += 1000) {
    const { data } = await client
      .from("planned_day_items")
      .select(ITEM_COLUMNS)
      .eq("family_id", familyId)
      .in("planned_day_id", ids)
      .order("id", { ascending: true })
      .range(offset, offset + 999);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const byDay = new Map<string, DbRow[]>();
  for (const r of rows) {
    const list = byDay.get(r.planned_day_id) ?? [];
    list.push(toLivedRow(r));
    byDay.set(r.planned_day_id, list);
  }
  return dayRows.map((d) => ({
    date: d.plan_date,
    dayType: d.day_type,
    rows: byDay.get(d.id) ?? [],
  }));
}

type TemplateRow = {
  id: string;
  name: string;
  day_type: string;
  default_weekdays: string | null;
  is_active: boolean;
  is_deleted: boolean;
  deleted_at: string | null;
  metadata: any;
  created_at: string;
};

async function loadAllTemplates(familyId: string): Promise<TemplateRow[]> {
  const { data } = await (supabaseAdmin as any)
    .from("day_templates")
    .select(
      "id, name, day_type, default_weekdays, is_active, is_deleted, deleted_at, metadata, created_at",
    )
    .eq("family_id", familyId);
  return (data ?? []) as TemplateRow[];
}

// ─── Creating a learned template ─────────────────────────────────────────────

export type LearnedTemplateView = {
  id: string;
  name: string;
  weekday: WeekdayKey;
  dayType: string;
  kind: DayKind;
  fromDate: string | null;
  stepCount: number;
  createdAt: string;
  isActive: boolean;
};

async function createLearnedTemplate(input: {
  familyId: string;
  userId: string;
  weekday: WeekdayKey;
  dayType: string;
  sourceDate: string;
  steps: DbRow[];
  existingNames: string[];
  language: string | null;
  by: "bear" | "parent";
}): Promise<{ id: string; name: string }> {
  const client = supabaseAdmin as any;
  const name = learnedTemplateName(
    input.weekday,
    input.dayType,
    input.language,
    input.existingNames,
  );
  const nowIso = new Date().toISOString();
  const { data: tpl, error } = await client
    .from("day_templates")
    .insert({
      family_id: input.familyId,
      name,
      description: null,
      default_weekdays: input.weekday,
      day_type: input.dayType,
      applies_on_vacation: input.dayType !== "standard",
      is_active: true,
      metadata: {
        learned: {
          archetype: archetypeKey(input.weekday, input.dayType),
          from_date: input.sourceDate,
          learned_at: nowIso,
          step_count: input.steps.length,
          by: input.by,
        },
      },
      created_by: input.userId,
      updated_by: input.userId,
    })
    .select("id")
    .single();
  if (error || !tpl) throw new Error(`learned-template-insert-failed:${error?.message}`);
  const items = input.steps.map((s, i) => {
    const r = s.raw;
    const fixed = Boolean(r.start_time_is_fixed) && Boolean(r.start_time);
    return {
      template_id: tpl.id,
      planned_day_id: null,
      family_id: input.familyId,
      position: i,
      day_segment: r.day_segment ?? "morning",
      // Only fixed anchors (school bus, therapy) keep their clock time; the
      // rest flows like the lived day did.
      start_time: fixed ? r.start_time : null,
      end_time: null,
      activity_concept_id: r.activity_concept_id ?? null,
      concept_key: r.concept_key ?? null,
      label: r.label ?? "",
      symbol: r.symbol ?? null,
      min_duration_seconds: r.min_duration_seconds ?? 0,
      estimated_duration_minutes: r.estimated_duration_minutes ?? null,
      start_time_is_fixed: fixed,
      is_routine: false,
      routine_color: null,
      source: "template",
      is_locked: false,
      energy_delta: r.energy_delta ?? null,
      metadata: {
        learned_from_date: input.sourceDate,
        ...(r.metadata?.routine_origin ? { routine_origin: r.metadata.routine_origin } : {}),
      },
    };
  });
  if (items.length) {
    const { error: itemsError } = await client.from("planned_day_items").insert(items);
    if (itemsError) {
      // Never leave a half template behind.
      await client
        .from("day_templates")
        .update({ is_deleted: true, deleted_at: nowIso })
        .eq("id", tpl.id);
      throw new Error(`learned-template-items-failed:${itemsError.message}`);
    }
  }
  await client.from("audit_events").insert({
    family_id: input.familyId,
    actor_user_id: input.userId,
    action: "template_learned",
    entity_table: "day_templates",
    entity_id: tpl.id,
    before: null,
    after: null,
    metadata: {
      name,
      archetype: archetypeKey(input.weekday, input.dayType),
      from_date: input.sourceDate,
      steps: items.length,
      by: input.by,
    },
  });
  return { id: tpl.id as string, name };
}

// ─── Preparing look-ahead days ───────────────────────────────────────────────

export type PrepareOutcome = "applied" | "repicked" | "kept" | "no_template" | "skipped";

function noteFromPick(pick: ResolvedTemplatePick): DayTemplatePickNote {
  return { ...pick, by: "bear", pickedAt: new Date().toISOString(), ackedAt: null };
}

/**
 * Lay the best template onto a day: an empty day is filled; a day the bear
 * prepared itself and nobody touched may switch to a better template (for
 * example the one just learned). Parent-chosen or edited days stay as they are.
 */
export async function prepareDayWithBestTemplate(
  familyId: string,
  userId: string,
  planDate: string,
  dayType: DayType,
  opts: { allowRepick: boolean },
): Promise<PrepareOutcome> {
  const client = supabaseAdmin as any;
  const { data: day } = await client
    .from("planned_days")
    .select("id, is_locked, cleared_at, metadata")
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (day?.is_locked || day?.cleared_at) return "skipped";
  const pick = await resolveTemplatePickForDate(familyId, planDate, dayType);
  if (!pick) return "no_template";
  let rows: any[] = [];
  if (day?.id) {
    const { data } = await client
      .from("planned_day_items")
      .select("source, is_deleted, deletion_reason, completed_at, child_vetoed_at, updated_at")
      .eq("planned_day_id", day.id)
      .eq("family_id", familyId);
    rows = (data ?? []) as any[];
  }
  const liveCount = rows.filter((r) => !r.is_deleted).length;
  if (liveCount === 0) {
    await applyTemplateHardOverwriteAsService(familyId, userId, planDate, pick.templateId, {
      note: noteFromPick(pick),
    });
    return "applied";
  }
  if (!opts.allowRepick) return "kept";
  const note = readTemplatePickNote(day?.metadata);
  const untouched =
    isDayUntouchedByParent(rows) && !rowsEditedAfterPick(rows, note?.pickedAt ?? "");
  if (!mayRepickDay(note, untouched, pick.templateId)) return "kept";
  await applyTemplateHardOverwriteAsService(familyId, userId, planDate, pick.templateId, {
    note: noteFromPick(pick),
  });
  return "repicked";
}

// ─── Daily run ───────────────────────────────────────────────────────────────

export type LearningRunResult = {
  learned: Array<{ id: string; name: string }>;
  prepared: Record<string, PrepareOutcome>;
};

/**
 * Learns at most once per Elija day. Safe to call on every page load and from
 * the cron: an optimistic claim on `family_settings.updated_at` lets exactly
 * one caller continue.
 */
export async function runTemplateLearningIfDue(
  familyId: string,
): Promise<LearningRunResult | null> {
  if (DEMO_FAMILIES.has(familyId)) return null;
  const today = elijaDayKey();
  const row = await loadSettingsRow(familyId);
  if (!row) return null;
  const settings = readSettings(row.metadata);
  if (!settings.enabled || settings.lastRunOn === today) return null;
  const client = supabaseAdmin as any;
  const { data: claimed, error: claimError } = await client
    .from("family_settings")
    .update({
      metadata: mergeSettings(row.metadata, { last_run_on: today }),
      updated_at: new Date().toISOString(),
    })
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .eq("updated_at", row.updated_at)
    .select("family_id");
  if (claimError) {
    console.warn("[templateLearning] claim failed", claimError.message);
    return null;
  }
  if (!claimed?.length) return null;
  // Look-ahead days are only laid out for families that keep automatic
  // preparation on (same switch as the nightly horizon); learning itself runs
  // either way, so a manual family still gets templates to pick from.
  return runTemplateLearning(
    familyId,
    today,
    row.system_output_language,
    row.proactive_prep_enabled !== false,
  );
}

async function runTemplateLearning(
  familyId: string,
  today: string,
  language: string | null,
  prepareLookAhead: boolean,
): Promise<LearningRunResult> {
  const userId = await getFirstFamilyAdminUserId(familyId);
  const result: LearningRunResult = { learned: [], prepared: {} };
  if (!userId) return result;
  const [templates, days] = await Promise.all([
    loadAllTemplates(familyId),
    loadDaysWithRows(familyId, addDaysIso(today, -LEARNING_RULES.windowDays), today),
  ]);
  const live = templates.filter((t) => !t.is_deleted);
  const plan = planTemplateLearning({
    days,
    templates: live.map((t) => ({
      id: t.id,
      dayType: t.day_type,
      weekdays: parseWeekdays(t.default_weekdays),
      isActive: t.is_active,
    })),
    blockedArchetypes: blockedArchetypes(
      templates
        .filter((t) => t.is_deleted)
        .map((t) => ({
          archetype: t.metadata?.learned?.archetype ?? null,
          deletedAt: t.deleted_at,
        })),
      today,
    ),
    today,
  });
  const names = live.map((t) => t.name);
  for (const p of plan) {
    const created = await createLearnedTemplate({
      familyId,
      userId,
      weekday: p.weekday,
      dayType: p.dayType,
      sourceDate: p.sourceDate,
      steps: p.steps,
      existingNames: names,
      language,
      by: "bear",
    });
    names.push(created.name);
    result.learned.push(created);
  }
  if (!prepareLookAhead) return result;
  // Tomorrow and the day after: always prepared, now with what was learned.
  for (const offset of [1, 2]) {
    const date = addDaysIso(today, offset);
    try {
      const resolved = await resolveDayTypeForDate(familyId, date);
      result.prepared[date] = await prepareDayWithBestTemplate(
        familyId,
        userId,
        date,
        resolved.dayType,
        { allowRepick: true },
      );
    } catch (err) {
      console.warn(
        "[templateLearning] prepare failed",
        date,
        err instanceof Error ? err.message : String(err),
      );
      result.prepared[date] = "skipped";
    }
  }
  return result;
}

// ─── Parent actions ──────────────────────────────────────────────────────────

/**
 * "Remember this day": the parent turns a lived day into a template — also
 * as a second variant when that weekday already has one (the bear then asks
 * which one fits, until the parent's choice is clear).
 */
export async function learnTemplateFromDay(
  familyId: string,
  userId: string,
  planDate: string,
): Promise<{ id: string; name: string }> {
  if (planDate > elijaDayKey()) throw new Error("template-learning-future-day");
  const [day] = await loadDaysWithRows(familyId, planDate, addDaysIso(planDate, 1));
  if (!day) throw new Error("template-learning-day-missing");
  const verdict = judgeLivedDay(day.rows);
  if (verdict.done < LEARNING_RULES.minLivedSteps)
    throw new Error("template-learning-too-few-steps");
  const row = await loadSettingsRow(familyId);
  const templates = (await loadAllTemplates(familyId)).filter((t) => !t.is_deleted);
  return createLearnedTemplate({
    familyId,
    userId,
    weekday: weekdayOf(planDate),
    dayType: day.dayType || "standard",
    sourceDate: planDate,
    steps: livedSteps(day.rows),
    existingNames: templates.map((t) => t.name),
    language: row?.system_output_language ?? null,
    by: "parent",
  });
}

export async function getDayTemplatePick(
  familyId: string,
  planDate: string,
): Promise<DayTemplatePickNote | null> {
  const { data } = await (supabaseAdmin as any)
    .from("planned_days")
    .select("metadata")
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  const note = readTemplatePickNote(data?.metadata);
  return shouldShowTemplatePickNote(note) ? note : null;
}

/** "Passt so": the note disappears and the bear keeps this day as it is. */
export async function acknowledgeDayTemplatePick(
  familyId: string,
  planDate: string,
): Promise<null> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("planned_days")
    .select("id, metadata")
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  const note = readTemplatePickNote(data?.metadata);
  if (!data?.id || !note || note.ackedAt) return null;
  await client
    .from("planned_days")
    .update({
      metadata: writeTemplatePickNote(data.metadata, {
        ...note,
        ackedAt: new Date().toISOString(),
      }),
    })
    .eq("id", data.id);
  return null;
}

// ─── Brain Board state ───────────────────────────────────────────────────────

export type CoverStatus = "own" | "learned" | "borrowed" | "none";
export type WeekCoverage = {
  weekday: WeekdayKey;
  regular: { status: CoverStatus; name: string | null };
  holiday: { status: CoverStatus; name: string | null };
};
export type TemplateLearningState = {
  syntheticDemo: boolean;
  enabled: boolean;
  lastRunOn: string | null;
  livedDays: number;
  learned: LearnedTemplateView[];
  week: WeekCoverage[];
  /** Today once it has enough done steps, else the most recent lived day ("remember this day"). */
  lastLivedDay: { date: string; steps: number; isToday: boolean } | null;
};

const WEEK_ORDER: WeekdayKey[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export async function getTemplateLearningState(familyId: string): Promise<TemplateLearningState> {
  const today = elijaDayKey();
  const [row, templates, days] = await Promise.all([
    loadSettingsRow(familyId),
    loadAllTemplates(familyId),
    // Through today: "remember this day" may use today once enough is done.
    loadDaysWithRows(familyId, addDaysIso(today, -LEARNING_RULES.windowDays), addDaysIso(today, 1)),
  ]);
  const settings = readSettings(row?.metadata);
  const live = templates.filter((t) => !t.is_deleted && t.is_active);
  const counts = new Map<string, number>();
  if (live.length) {
    // Paged: the Data API stops at 1000 rows without saying so.
    for (let offset = 0; ; offset += 1000) {
      const { data: itemRows } = await (supabaseAdmin as any)
        .from("planned_day_items")
        .select("id, template_id")
        .eq("family_id", familyId)
        .is("planned_day_id", null)
        .eq("is_deleted", false)
        .in(
          "template_id",
          live.map((t) => t.id),
        )
        .order("id", { ascending: true })
        .range(offset, offset + 999);
      for (const r of (itemRows ?? []) as any[])
        counts.set(r.template_id, (counts.get(r.template_id) ?? 0) + 1);
      if (!itemRows || itemRows.length < 1000) break;
    }
  }
  const candidates = live.map((t) => ({
    id: t.id,
    name: t.name,
    dayType: t.day_type,
    weekdays: parseWeekdays(t.default_weekdays),
    learned: Boolean(t.metadata?.learned),
    parentChoices: 0,
  }));
  const cover = (weekday: WeekdayKey, dayType: string) => {
    const pick = rankTemplatesForDay(candidates, weekday, dayType);
    if (!pick) return { status: "none" as const, name: null };
    if (pick.match !== "exact") return { status: "borrowed" as const, name: pick.templateName };
    return {
      status: pick.learned ? ("learned" as const) : ("own" as const),
      name: pick.templateName,
    };
  };
  const judged = days.map((d) => ({ date: d.date, verdict: judgeLivedDay(d.rows) }));
  const todayJudged = judged.find((d) => d.date === today) ?? null;
  const lived = judged
    .filter((d) => d.date < today && d.verdict.ok)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const rememberDay =
    todayJudged && todayJudged.verdict.done >= LEARNING_RULES.minLivedSteps
      ? { date: today, steps: todayJudged.verdict.done, isToday: true }
      : lived[0]
        ? { date: lived[0].date, steps: lived[0].verdict.done, isToday: false }
        : null;
  const learned = templates
    .filter((t) => !t.is_deleted && t.metadata?.learned)
    .map((t) => {
      const weekdays = parseWeekdays(t.default_weekdays);
      const weekday = (weekdays[0] ?? WEEKDAYS[1]) as WeekdayKey;
      return {
        id: t.id,
        name: t.name,
        weekday,
        dayType: t.day_type,
        kind: dayKindFor(t.day_type, weekday),
        fromDate:
          typeof t.metadata.learned.from_date === "string" ? t.metadata.learned.from_date : null,
        stepCount: counts.get(t.id) ?? Number(t.metadata.learned.step_count ?? 0),
        createdAt: t.created_at,
        isActive: t.is_active,
      };
    })
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return {
    syntheticDemo: familyId === DEMO_SANDBOX_FAMILY_ID,
    enabled: settings.enabled,
    lastRunOn: settings.lastRunOn,
    livedDays: lived.length,
    learned,
    week: WEEK_ORDER.map((weekday) => ({
      weekday,
      regular: cover(weekday, "standard"),
      holiday: cover(weekday, "holiday_home"),
    })),
    lastLivedDay: rememberDay,
  };
}
