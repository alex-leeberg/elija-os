/**
 * Auto-Update für Vorlagen (server-only).
 *
 * Templates are waterfall rows in `planned_day_items` (template_id set,
 * planned_day_id null). Once per family day the detector compares each
 * template with the days planned from it and changes the TEMPLATE only —
 * never a planned day, so today and history stay intact. Additions are
 * placed after their usual neighbour (no clock time). Every change is a
 * compact diff in `template_auto_updates`; a full copy of the template is
 * kept in `day_template_snapshots` on the 1st of each month and right before
 * every auto-update or restore, so any older state can be brought back.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { fetchAllRows } from "./fetchAllRows";
import { effectiveEnergyDelta } from "@elija-os/core/energy/impactScale";
import { effectiveSequenceStep } from "@elija-os/core/energy/tideSequence";
import { revertMovedOrder } from "@elija-os/core/planner/templateAutoUpdate";
import {
  AUTO_UPDATE_THRESHOLDS,
  detectSequenceInsights,
  detectTemplateDrift,
  isParentRemoval,
  monthlySnapshotDue,
  normalizeAutoUpdateMode,
  normalizeAutoUpdateApproval,
  pruneDriftToTemplate,
  shouldApplyDriftNow,
  type AutoUpdateApproval,
  planTemplateOrder,
  reachedBehindWindow,
  selectArchetypeDays,
  templateAdherence,
  type AutoUpdateMode,
  type AutoUpdateThresholds,
  type ObservedDay,
  type SequenceInsightStep,
  type TemplateDrift,
} from "@elija-os/core/planner/templateAutoUpdate";
import { elijaDayKey } from "@elija-os/core/time/berlinNow";
import { isDayUntouchedByParent, mergeDayAutoUpdateMark, readDayAutoUpdateMark, type DayAutoUpdateMark } from "@elija-os/core/planner/autoUpdateDayRefresh";
import { dayKindFor, weekdayOf, type DayKind } from "@elija-os/core/planner/templateLearning";
import { addDaysIso } from "@/lib/planner/today";
import { applyTemplateHardOverwriteAsService } from "./dayPlanCore.server";
import { syncDuePromisesForDate } from "./wishPromisePlan.server";
import { getFirstFamilyAdminUserId, resolveDayTypeForDate, resolveTemplateIdForDate } from "./planner/dayResolver.server";

import { pickTemplateForWeekdayAndType, weekdayKeyForIsoDate } from "./planner/dayResolver.server";
import { DEMO_SANDBOX_FAMILY_ID } from "@/lib/demo/sandboxPolicy";

/** Applied entries kept per template; reverted ones stay (they remember "never again"). */
const MAX_APPLIED_PER_TEMPLATE = 10;
const MAX_MONTHLY_PER_TEMPLATE = 13;
const MAX_EVENT_SNAPSHOTS_PER_TEMPLATE = 10;

export type AutoUpdateRemoved = { conceptId: string; conceptKey: string | null; label: string; itemIds: string[]; days: number; daysSeen: number };
export type AutoUpdateAdded = {
  conceptId: string;
  conceptKey: string | null;
  label: string;
  itemId: string;
  afterConceptId: string | null;
  /** Exact template row it follows (absent on entries written before 2026-11-17). */
  afterItemId?: string | null;
  afterConceptKey: string | null;
  afterLabel: string | null;
  anchorShare: number;
  bridge: boolean;
  /** Tide steps for the visual (absent on entries written before 2026-11-17). */
  step?: string | null;
  afterStep?: string | null;
  days: number;
  daysSeen: number;
};
export type AutoUpdateMoved = {
  conceptId: string;
  conceptKey: string | null;
  label: string;
  itemId: string;
  /** Template row it followed before (undo puts it back there). */
  fromAfterItemId: string | null;
  fromAfterLabel: string | null;
  afterItemId: string | null;
  afterConceptKey: string | null;
  afterLabel: string | null;
  anchorShare: number;
  bridge: boolean;
  step: string | null;
  afterStep: string | null;
  days: number;
  daysSeen: number;
};
export type TemplateAutoUpdateEntry = {
  demoExample?: boolean;
  id: string;
  templateId: string;
  templateName: string;
  status: "applied" | "reverted" | "proposed" | "dismissed";
  mode: AutoUpdateMode;
  daysSeen: number;
  removed: AutoUpdateRemoved[];
  added: AutoUpdateAdded[];
  moved: AutoUpdateMoved[];
  seenAt: string | null;
  createdAt: string;
  revertedAt: string | null;
};
export type SnapshotItem = {
  id: string;
  parentId: string | null;
  position: number;
  conceptId: string | null;
  conceptKey: string | null;
  label: string;
  symbol: string | null;
  isRoutine: boolean;
  startTime: string | null;
  daySegment: string | null;
  minDurationSeconds: number | null;
  estimatedDurationMinutes: number | null;
};
export type TemplateSnapshot = {
  id: string;
  templateId: string;
  templateName: string;
  reason: "monthly" | "pre_update" | "pre_restore";
  itemCount: number;
  /** Top-level concept keys for the visual strip (max 12). */
  preview: Array<{ conceptKey: string | null; label: string }>;
  createdAt: string;
};
export type InsightStepView = SequenceInsightStep & { conceptKey: string | null };
/** Read-only sequence check of one template (never applied automatically). */
export type TemplateInsightView = {
  templateId: string;
  templateName: string;
  daysSeen: number;
  stepCount: number;
  bridges: Array<{ after: InsightStepView; bridge: InsightStepView }>;
  stacks: Array<{ first: InsightStepView; second: InsightStepView }>;
  frictions: Array<{
    itemId: string;
    step: InsightStepView;
    vetoDays: number;
    removedDays: number;
    days: number;
    presentDays: number;
    before: InsightStepView | null;
    afterDrain: boolean;
  }>;
};
export type TemplateAutoUpdateState = {
  mode: AutoUpdateMode;
  approval: AutoUpdateApproval;
  entries: TemplateAutoUpdateEntry[];
  snapshots: TemplateSnapshot[];
  unseenCount: number;
  insights: TemplateInsightView[];
};

function addDays(iso: string, delta: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

async function loadMode(familyId: string) {
  const { data } = await (supabaseAdmin as any)
    .from("family_settings")
    .select("template_auto_update_mode, template_auto_update_last_run_on, template_auto_update_approval")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  return {
    mode: normalizeAutoUpdateMode(data?.template_auto_update_mode),
    approval: normalizeAutoUpdateApproval(data?.template_auto_update_approval),
    lastRunOn: (data?.template_auto_update_last_run_on as string | null) ?? null,
  };
}

type TemplateRow = { id: string; name: string; default_weekdays: string | null; day_type: string; is_active: boolean };

async function loadTemplates(familyId: string): Promise<TemplateRow[]> {
  const { data } = await (supabaseAdmin as any)
    .from("day_templates")
    .select("id, name, default_weekdays, day_type, is_active")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .eq("is_active", true);
  return (data ?? []) as TemplateRow[];
}

const TEMPLATE_ITEM_COLUMNS =
  "id, template_id, parent_item_id, position, activity_concept_id, concept_key, label, symbol, is_routine, start_time, day_segment, min_duration_seconds, estimated_duration_minutes, energy_step_v2, energy_delta";

async function loadTemplateItems(familyId: string, templateId: string) {
  const { data } = await (supabaseAdmin as any)
    .from("planned_day_items")
    .select(TEMPLATE_ITEM_COLUMNS)
    .eq("template_id", templateId)
    .eq("family_id", familyId)
    .is("planned_day_id", null)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  return (data ?? []) as any[];
}

type SequenceContext = {
  daysByTemplate: Map<string, ObservedDay[]>;
  /** Top-level template rows (routine children excluded), in waterfall order. */
  itemsByTemplate: Map<string, any[]>;
  conceptById: Map<string, any>;
  /** Tide step per concept: template row override first, then the activity. */
  energyByTemplate: Map<string, Map<string, string | null>>;
};

type DayRow = { id: string; plan_date: string; day_type: string | null; template_id: string | null };

/** Days checked per template before items are read: the window plus a few older ones for empty days. */
const ARCHETYPE_SPARE_DAYS = 3;

/**
 * Real days per template, judged by archetype memory (`selectArchetypeDays`):
 * each planned day belongs to the template it was built from (weekday + day
 * type only as fallback), so holidays never water down a school template —
 * they simply belong to the holiday template. Only the candidate days' rows
 * are read.
 */
async function loadObservedDays(
  familyId: string,
  templates: TemplateRow[],
  th: AutoUpdateThresholds,
  today: string,
  onlyTemplateIds?: readonly string[],
): Promise<Map<string, ObservedDay[]>> {
  const client = supabaseAdmin as any;
  const out = new Map<string, ObservedDay[]>();
  if (!templates.length) return out;
  const { data: days } = await client
    .from("planned_days")
    .select("id, plan_date, day_type, template_id")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .gte("plan_date", addDays(today, -th.lookbackDays))
    .lt("plan_date", today)
    .order("plan_date", { ascending: false })
    .limit(1000);
  const dayRows = (days ?? []) as DayRow[];

  const asResolverTemplates = templates.map((t) => ({
    id: t.id, familyId, name: t.name, description: null, defaultWeekdays: t.default_weekdays ?? "", dayType: t.day_type as any, isActive: t.is_active, blocks: [],
  }));
  const daysPerTemplate = new Map<string, DayRow[]>();
  for (const d of dayRows) {
    // The template the day was actually built from wins; weekday matching is only the fallback.
    const explicit = d.template_id ? asResolverTemplates.find((t) => t.id === d.template_id) : undefined;
    const tpl = explicit ?? (d.template_id ? null : pickTemplateForWeekdayAndType(asResolverTemplates as any, weekdayKeyForIsoDate(d.plan_date), (d.day_type ?? "standard") as any));
    if (!tpl || (onlyTemplateIds && !onlyTemplateIds.includes(tpl.id))) continue;
    daysPerTemplate.set(tpl.id, [...(daysPerTemplate.get(tpl.id) ?? []), d]);
  }
  const candidates: DayRow[] = [];
  for (const list of daysPerTemplate.values()) {
    const windowed = list.filter((d) => d.plan_date >= addDays(today, -th.windowDays));
    candidates.push(...list.slice(0, Math.max(windowed.length, th.recentDays) + ARCHETYPE_SPARE_DAYS));
  }

  const items: any[] = [];
  const ids = candidates.map((d) => d.id);
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    for (let offset = 0; ; offset += 1000) {
      const { data } = await client
        .from("planned_day_items")
        .select("planned_day_id, activity_concept_id, label, source, is_deleted, deletion_reason, child_vetoed_at, position, is_routine, parent_item_id")
        .in("planned_day_id", chunk)
        .order("id", { ascending: true })
        .range(offset, offset + 999);
      items.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
  }
  const itemsByDay = new Map<string, any[]>();
  for (const it of items) {
    // Top-level waterfall only: routine containers and their nested steps are not single activities.
    if (it.is_routine || it.parent_item_id) continue;
    const arr = itemsByDay.get(it.planned_day_id) ?? [];
    arr.push(it);
    itemsByDay.set(it.planned_day_id, arr);
  }

  for (const [templateId, list] of daysPerTemplate) {
    const observed: ObservedDay[] = [];
    for (const d of list) {
      const dayItems = itemsByDay.get(d.id) ?? [];
      if (!dayItems.length) continue;
      observed.push({
        date: d.plan_date,
        items: dayItems.map((i) => {
          const vetoed = Boolean(i.child_vetoed_at) || /veto/i.test(String(i.deletion_reason ?? ""));
          return {
            conceptId: i.activity_concept_id ?? null,
            label: i.label ?? "",
            source: i.source ?? "manual",
            isDeleted: Boolean(i.is_deleted),
            removedByParent: Boolean(i.is_deleted) && !vetoed && isParentRemoval(i.deletion_reason),
            vetoedByChild: vetoed,
            position: Number(i.position ?? 0),
          };
        }),
      });
    }
    const picked = selectArchetypeDays(observed, today, th);
    if (picked.length) out.set(templateId, picked);
  }
  return out;
}

/**
 * Everything the detector and the read-only sequence check need, in a fixed
 * number of queries: the archetype days per template with their top-level
 * rows, all template rows, and the activities involved.
 */
async function loadSequenceContext(familyId: string, templates: TemplateRow[], th: AutoUpdateThresholds, today: string): Promise<SequenceContext> {
  const client = supabaseAdmin as any;
  const itemsByTemplate = new Map<string, any[]>();
  const conceptById = new Map<string, any>();
  const energyByTemplate = new Map<string, Map<string, string | null>>();
  if (!templates.length) return { daysByTemplate: new Map(), itemsByTemplate, conceptById, energyByTemplate };

  const [{ data: tplRows }, daysByTemplate] = await Promise.all([
    fetchAllRows((from, to) =>
      client
        .from("planned_day_items")
        .select(TEMPLATE_ITEM_COLUMNS)
        .in("template_id", templates.map((t) => t.id))
        .eq("family_id", familyId)
        .is("planned_day_id", null)
        .eq("is_deleted", false)
        .is("parent_item_id", null)
        .order("position", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    loadObservedDays(familyId, templates, th, today),
  ]);
  for (const r of (tplRows ?? []) as any[]) {
    const arr = itemsByTemplate.get(r.template_id) ?? [];
    arr.push(r);
    itemsByTemplate.set(r.template_id, arr);
  }

  const conceptIds = new Set<string>();
  for (const list of daysByTemplate.values()) for (const d of list) for (const i of d.items) if (i.conceptId) conceptIds.add(i.conceptId);
  for (const list of itemsByTemplate.values()) for (const i of list) if (i.activity_concept_id) conceptIds.add(i.activity_concept_id);
  const all = [...conceptIds];
  for (let i = 0; i < all.length; i += 150) {
    const { data } = await client.from("activity_concepts").select("id, concept_key, label, energy_step_v2, energy_model_v2_needs_review, energy_delta, energy_impact, cognitive_load_int").in("id", all.slice(i, i + 150));
    for (const c of (data ?? []) as any[]) conceptById.set(c.id, c);
  }
  // Same precedence as the live ledger: row override > reviewed v2 label > legacy booking.
  const conceptStep = (c: any) =>
    effectiveSequenceStep({
      step: c.energy_model_v2_needs_review ? null : c.energy_step_v2,
      bookedDelta: effectiveEnergyDelta({ energyDelta: c.energy_delta, energyImpact: c.energy_impact, cognitiveLoad: c.cognitive_load_int }),
    });
  for (const t of templates) {
    const map = new Map<string, string | null>();
    for (const [id, c] of conceptById) map.set(id, conceptStep(c));
    for (const row of itemsByTemplate.get(t.id) ?? []) {
      if (!row.activity_concept_id) continue;
      const own = effectiveSequenceStep({ step: row.energy_step_v2, bookedDelta: row.energy_delta });
      if (own) map.set(row.activity_concept_id, own);
    }
    energyByTemplate.set(t.id, map);
  }
  return { daysByTemplate, itemsByTemplate, conceptById, energyByTemplate };
}

const toTemplateInputs = (rows: any[]) =>
  rows.filter((i) => !i.is_routine).map((i) => ({ id: i.id, conceptId: i.activity_concept_id, label: i.label, position: i.position }));

/** Concepts per template whose change a parent undid — never proposed again. */
async function loadRejectedConcepts(familyId: string): Promise<Map<string, Set<string>>> {
  const { data: reverted } = await (supabaseAdmin as any)
    .from("template_auto_updates")
    .select("template_id, removed, added, moved")
    .eq("family_id", familyId)
    .in("status", ["reverted", "dismissed"]);
  const rejectedByTpl = new Map<string, Set<string>>();
  for (const r of (reverted ?? []) as any[]) {
    const set = rejectedByTpl.get(r.template_id) ?? new Set<string>();
    for (const x of [...(r.removed ?? []), ...(r.added ?? []), ...(r.moved ?? [])]) set.add(x.conceptId);
    rejectedByTpl.set(r.template_id, set);
  }
  return rejectedByTpl;
}

/** Runs the detector at most once per family day. Safe to call on every page load. */
export async function runTemplateAutoUpdateIfDue(familyId: string): Promise<void> {
  const client = supabaseAdmin as any;
  const today = elijaDayKey();
  const { mode, approval, lastRunOn } = await loadMode(familyId);
  if (lastRunOn === today) return;
  // Atomic claim: only the request that flips the date continues.
  const { data: claimed, error: claimError } = await client
    .from("family_settings")
    .update({ template_auto_update_last_run_on: today })
    .eq("family_id", familyId)
    .or(`template_auto_update_last_run_on.is.null,template_auto_update_last_run_on.neq.${today}`)
    .select("family_id");
  if (claimError) {
    console.warn("[templateAutoUpdate] claim failed", claimError.message);
    return;
  }
  if (!claimed?.length) return;

  const templates = await loadTemplates(familyId);
  if (!templates.length) return;
  await ensureMonthlySnapshots(familyId, templates, today);
  if (mode === "off") return;

  const ctx = await loadSequenceContext(familyId, templates, AUTO_UPDATE_THRESHOLDS[mode], today);

  const rejectedByTpl = await loadRejectedConcepts(familyId);

  for (const tpl of templates) {
    const observed = ctx.daysByTemplate.get(tpl.id) ?? [];
    if (!observed.length) continue;
    const tplItems = ctx.itemsByTemplate.get(tpl.id) ?? [];
    const drift = detectTemplateDrift({
      items: toTemplateInputs(tplItems),
      days: observed,
      mode,
      rejectedConceptIds: rejectedByTpl.get(tpl.id),
      energyByConcept: ctx.energyByTemplate.get(tpl.id),
    });
    if (!drift) continue;
    if (!shouldApplyDriftNow(approval)) {
      await storeProposal(familyId, tpl.id, mode, drift, tplItems, ctx.conceptById);
      continue;
    }
    await createSnapshot(familyId, tpl.id, "pre_update");
    await applyDrift(familyId, tpl.id, mode, drift, tplItems, ctx.conceptById);
  }
}

/** Read-only sequence check for every active template (bridges, stacks, friction). */
async function loadTemplateInsights(familyId: string, mode: AutoUpdateMode): Promise<TemplateInsightView[]> {
  const templates = await loadTemplates(familyId);
  if (!templates.length) return [];
  const th = AUTO_UPDATE_THRESHOLDS[mode === "off" ? "standard" : mode];
  const [ctx, rejectedByTpl] = await Promise.all([
    loadSequenceContext(familyId, templates, th, elijaDayKey()),
    // Before the table exists (draft not accepted) nothing was ever undone.
    loadRejectedConcepts(familyId).catch(() => new Map<string, Set<string>>()),
  ]);
  const view = (s: SequenceInsightStep): InsightStepView => ({ ...s, conceptKey: ctx.conceptById.get(s.conceptId)?.concept_key ?? null });
  const out: TemplateInsightView[] = [];
  for (const tpl of templates) {
    const rows = ctx.itemsByTemplate.get(tpl.id) ?? [];
    if (!rows.length) continue;
    const ins = detectSequenceInsights({
      items: toTemplateInputs(rows),
      days: ctx.daysByTemplate.get(tpl.id) ?? [],
      mode,
      rejectedConceptIds: rejectedByTpl.get(tpl.id),
      energyByConcept: ctx.energyByTemplate.get(tpl.id),
    });
    out.push({
      templateId: tpl.id,
      templateName: tpl.name,
      daysSeen: ins.daysSeen,
      stepCount: rows.length,
      bridges: ins.bridges.map((b) => ({ after: view(b.after), bridge: view(b.bridge) })),
      stacks: ins.stacks.map((x) => ({ first: view(x.first), second: view(x.second) })),
      frictions: ins.frictions.map((f) => ({ ...f, step: view(f.step), before: f.before ? view(f.before) : null })),
    });
  }
  // Templates that need attention first.
  return out.sort((a, b) => b.frictions.length + b.stacks.length - (a.frictions.length + a.stacks.length) || a.templateName.localeCompare(b.templateName));
}

async function applyDrift(
  familyId: string,
  templateId: string,
  mode: AutoUpdateMode,
  drift: TemplateDrift,
  tplItems: any[],
  byId: Map<string, any>,
  acknowledgedAt: string | null = null,
) {
  const client = supabaseAdmin as any;
  const nowIso = new Date().toISOString();
  const removedIds = drift.removed.flatMap((r) => r.itemIds);
  if (removedIds.length) {
    await client.from("planned_day_items").update({ is_deleted: true, deleted_at: nowIso, deletion_reason: "template_auto_update" }).in("id", removedIds).eq("family_id", familyId);
  }

  const order = planTemplateOrder(tplItems.map((i) => ({ id: i.id, conceptId: i.activity_concept_id })), drift);
  const newIdByConcept = new Map<string, string>();
  for (const a of drift.added) {
    const c = byId.get(a.conceptId);
    const { data: row } = await client
      .from("planned_day_items")
      .insert({
        template_id: templateId,
        family_id: familyId,
        position: order.indexOf(`new:${a.conceptId}`),
        activity_concept_id: a.conceptId,
        concept_key: c?.concept_key ?? null,
        label: c?.label ?? a.label,
        symbol: "□",
        source: "template",
        is_locked: false,
        metadata: { auto_update: true },
      })
      .select("id")
      .single();
    if (row?.id) newIdByConcept.set(a.conceptId, row.id);
  }
  const finalOrder = order.map((id) => (id.startsWith("new:") ? newIdByConcept.get(id.slice(4)) : id)).filter(Boolean) as string[];
  await Promise.all(
    finalOrder.map((id, position) => client.from("planned_day_items").update({ position }).eq("id", id).eq("family_id", familyId)),
  );

  const added: AutoUpdateAdded[] = drift.added
    .filter((a) => newIdByConcept.has(a.conceptId))
    .map((a) => ({
      conceptId: a.conceptId,
      conceptKey: byId.get(a.conceptId)?.concept_key ?? null,
      label: byId.get(a.conceptId)?.label ?? a.label,
      itemId: newIdByConcept.get(a.conceptId) as string,
      afterConceptId: a.afterConceptId,
      afterItemId: a.afterItemId ?? null,
      afterConceptKey: a.afterConceptId ? (byId.get(a.afterConceptId)?.concept_key ?? null) : null,
      afterLabel: a.afterLabel,
      anchorShare: Math.round(a.anchorShare * 100) / 100,
      bridge: a.bridge,
      step: a.step,
      afterStep: a.afterStep,
      days: a.days,
      daysSeen: a.daysSeen,
    }));
  const moved = describeMoves(drift, tplItems, byId);
  const { data: entry } = await client.from("template_auto_updates").insert({
    family_id: familyId,
    template_id: templateId,
    status: "applied",
    mode,
    days_seen: drift.daysSeen,
    removed: describeRemovals(drift, byId),
    added,
    moved,
    seen_at: acknowledgedAt,
  }).select("id").single();
  if (entry?.id) {
    await refreshUntouchedDays(familyId, templateId, entry.id, acknowledgedAt).catch((err) =>
      console.warn("[templateAutoUpdate] day refresh failed", err instanceof Error ? err.message : err),
    );
  }
  const { data: old } = await client
    .from("template_auto_updates")
    .select("id")
    .eq("template_id", templateId)
    .eq("status", "applied")
    .order("created_at", { ascending: false })
    .range(MAX_APPLIED_PER_TEMPLATE, MAX_APPLIED_PER_TEMPLATE + 50);
  if (old?.length) await client.from("template_auto_updates").delete().in("id", old.map((o: any) => o.id));
}

function describeRemovals(drift: TemplateDrift, byId: Map<string, any>): AutoUpdateRemoved[] {
  return drift.removed.map((r) => ({ ...r, conceptKey: byId.get(r.conceptId)?.concept_key ?? null })) as AutoUpdateRemoved[];
}

function describeMoves(drift: TemplateDrift, tplItems: any[], byId: Map<string, any>): AutoUpdateMoved[] {
  const tplById = new Map(tplItems.map((i) => [i.id, i]));
  return drift.moved.map((m) => ({
    conceptId: m.conceptId,
    conceptKey: byId.get(m.conceptId)?.concept_key ?? null,
    label: m.label,
    itemId: m.itemId,
    fromAfterItemId: m.fromAfterItemId,
    fromAfterLabel: m.fromAfterLabel,
    afterItemId: m.afterItemId,
    afterConceptKey: m.afterConceptId ? (byId.get(m.afterConceptId)?.concept_key ?? tplById.get(m.afterItemId ?? "")?.concept_key ?? null) : null,
    afterLabel: m.afterLabel,
    anchorShare: Math.round(m.anchorShare * 100) / 100,
    bridge: m.bridge,
    step: m.step,
    afterStep: m.afterStep,
    days: m.days,
    daysSeen: m.daysSeen,
  }));
}

/** Proposal mode: the template stays untouched; one open suggestion per template (newest wins). */
async function storeProposal(familyId: string, templateId: string, mode: AutoUpdateMode, drift: TemplateDrift, tplItems: any[], byId: Map<string, any>) {
  const client = supabaseAdmin as any;
  await client.from("template_auto_updates").delete().eq("family_id", familyId).eq("template_id", templateId).eq("status", "proposed");
  const added: AutoUpdateAdded[] = drift.added.map((a) => ({
    conceptId: a.conceptId,
    conceptKey: byId.get(a.conceptId)?.concept_key ?? null,
    label: byId.get(a.conceptId)?.label ?? a.label,
    itemId: "",
    afterConceptId: a.afterConceptId,
    afterItemId: a.afterItemId ?? null,
    afterConceptKey: a.afterConceptId ? (byId.get(a.afterConceptId)?.concept_key ?? null) : null,
    afterLabel: a.afterLabel,
    anchorShare: Math.round(a.anchorShare * 100) / 100,
    bridge: a.bridge,
    step: a.step,
    afterStep: a.afterStep,
    days: a.days,
    daysSeen: a.daysSeen,
  }));
  await client.from("template_auto_updates").insert({
    family_id: familyId,
    template_id: templateId,
    status: "proposed",
    mode,
    days_seen: drift.daysSeen,
    removed: describeRemovals(drift, byId),
    added,
    moved: describeMoves(drift, tplItems, byId),
    proposal: drift,
  });
}

/** A parent accepts a suggestion: snapshot, then exactly the automatic path (undo stays available). */
export async function acceptTemplateAutoUpdateProposal(familyId: string, id: string) {
  const client = supabaseAdmin as any;
  if (await changeDemoExample(familyId, id, "accept")) return;
  const { data: row } = await client
    .from("template_auto_updates")
    .select("id, template_id, status, mode, proposal")
    .eq("id", id)
    .eq("family_id", familyId)
    .maybeSingle();
  if (!row || row.status !== "proposed" || !row.proposal) return;
  const rows = (await loadTemplateItems(familyId, row.template_id)).filter((r: any) => !r.parent_item_id);
  const drift = pruneDriftToTemplate(row.proposal as TemplateDrift, new Set(rows.map((r: any) => r.id)));
  const now = new Date().toISOString();
  if (drift) {
    const conceptIds = [...new Set([...drift.added.map((a) => a.conceptId), ...rows.map((r: any) => r.activity_concept_id)].filter(Boolean))];
    const byId = new Map<string, any>();
    for (let i = 0; i < conceptIds.length; i += 150) {
      const { data } = await client.from("activity_concepts").select("id, concept_key, label").in("id", conceptIds.slice(i, i + 150));
      for (const c of (data ?? []) as any[]) byId.set(c.id, c);
    }
    await createSnapshot(familyId, row.template_id, "pre_update");
    // Mark this decision as seen at creation, including each refreshed day's mark.
    // Do not acknowledge unrelated automatic changes on the same template.
    await applyDrift(familyId, row.template_id, normalizeAutoUpdateMode(row.mode), drift, rows, byId, now);
  }
  await client.from("template_auto_updates").update({ status: "accepted", seen_at: now }).eq("id", id);
}

/** "Nicht übernehmen": these patterns are never suggested again for this template (like an undo). */
export async function dismissTemplateAutoUpdateProposal(familyId: string, userId: string, id: string) {
  const now = new Date().toISOString();
  await (supabaseAdmin as any)
    .from("template_auto_updates")
    .update({ status: "dismissed", seen_at: now, reverted_at: now, reverted_by: userId })
    .eq("id", id)
    .eq("family_id", familyId)
    .eq("status", "proposed");
}

export async function setTemplateAutoUpdateApproval(familyId: string, approval: AutoUpdateApproval) {
  await (supabaseAdmin as any).from("family_settings").update({ template_auto_update_approval: approval }).eq("family_id", familyId);
}

/* ---------- Snapshots (versions) ---------- */

async function ensureMonthlySnapshots(familyId: string, templates: TemplateRow[], today: string) {
  const { data } = await (supabaseAdmin as any)
    .from("day_template_snapshots")
    .select("template_id, created_at")
    .eq("family_id", familyId)
    .eq("reason", "monthly")
    .order("created_at", { ascending: false })
    .limit(200);
  const last = new Map<string, string>();
  for (const r of (data ?? []) as any[]) if (!last.has(r.template_id)) last.set(r.template_id, r.created_at);
  for (const t of templates) {
    if (monthlySnapshotDue(last.get(t.id) ?? null, today)) await createSnapshot(familyId, t.id, "monthly");
  }
}

async function createSnapshot(familyId: string, templateId: string, reason: TemplateSnapshot["reason"]) {
  const client = supabaseAdmin as any;
  const rows = await loadTemplateItems(familyId, templateId);
  if (!rows.length) return;
  const items: SnapshotItem[] = rows.map((r) => ({
    id: r.id,
    parentId: r.parent_item_id ?? null,
    position: r.position ?? 0,
    conceptId: r.activity_concept_id ?? null,
    conceptKey: r.concept_key ?? null,
    label: r.label ?? "",
    symbol: r.symbol ?? null,
    isRoutine: Boolean(r.is_routine),
    startTime: r.start_time ? String(r.start_time).slice(0, 5) : null,
    daySegment: r.day_segment ?? null,
    minDurationSeconds: r.min_duration_seconds ?? null,
    estimatedDurationMinutes: r.estimated_duration_minutes ?? null,
  }));
  await client.from("day_template_snapshots").insert({
    family_id: familyId,
    template_id: templateId,
    reason,
    item_count: items.filter((i) => !i.parentId).length,
    items,
  });
  const keep = reason === "monthly" ? MAX_MONTHLY_PER_TEMPLATE : MAX_EVENT_SNAPSHOTS_PER_TEMPLATE;
  let q = client.from("day_template_snapshots").select("id").eq("template_id", templateId);
  q = reason === "monthly" ? q.eq("reason", "monthly") : q.neq("reason", "monthly");
  const { data: old } = await q.order("created_at", { ascending: false }).range(keep, keep + 50);
  if (old?.length) await client.from("day_template_snapshots").delete().in("id", old.map((o: any) => o.id));
}

/** Brings a template back to a snapshot. The current state is saved first, so a restore can be undone too. */
export async function restoreTemplateSnapshot(familyId: string, snapshotId: string) {
  const client = supabaseAdmin as any;
  const { data: snap } = await client
    .from("day_template_snapshots")
    .select("id, template_id, items")
    .eq("id", snapshotId)
    .eq("family_id", familyId)
    .maybeSingle();
  if (!snap) throw new Error("snapshot-not-found");
  const items = (snap.items ?? []) as SnapshotItem[];
  if (!items.length) return;
  await createSnapshot(familyId, snap.template_id, "pre_restore");
  await client
    .from("planned_day_items")
    .update({ is_deleted: true, deleted_at: new Date().toISOString(), deletion_reason: "template_snapshot_restore" })
    .eq("template_id", snap.template_id)
    .eq("family_id", familyId)
    .is("planned_day_id", null)
    .eq("is_deleted", false);
  const idMap = new Map<string, string>();
  const insert = async (rows: SnapshotItem[]) => {
    for (const r of rows) {
      const { data } = await client
        .from("planned_day_items")
        .insert({
          template_id: snap.template_id,
          family_id: familyId,
          parent_item_id: r.parentId ? (idMap.get(r.parentId) ?? null) : null,
          position: r.position,
          activity_concept_id: r.conceptId,
          concept_key: r.conceptKey,
          label: r.label,
          symbol: r.symbol ?? "□",
          is_routine: r.isRoutine,
          start_time: r.startTime,
          day_segment: r.daySegment,
          min_duration_seconds: r.minDurationSeconds ?? 0,
          estimated_duration_minutes: r.estimatedDurationMinutes,
          source: "template",
          is_locked: false,
        })
        .select("id")
        .single();
      if (data?.id) idMap.set(r.id, data.id);
    }
  };
  await insert(items.filter((i) => !i.parentId));
  await insert(items.filter((i) => i.parentId));
}

/* ---------- Read / acknowledge / revert / mode ---------- */

export async function getTemplateAutoUpdateState(familyId: string): Promise<TemplateAutoUpdateState> {
  const client = supabaseAdmin as any;
  const { mode, approval } = await loadMode(familyId);
  const [{ data }, { data: snaps }, insights] = await Promise.all([
    client
      .from("template_auto_updates")
      .select("id, template_id, status, mode, days_seen, removed, added, moved, seen_at, created_at, reverted_at, demo_example, day_templates(name)")
      .eq("family_id", familyId)
      .neq("status", "accepted")
      .order("created_at", { ascending: false })
      .limit(40),
    client
      .from("day_template_snapshots")
      .select("id, template_id, reason, item_count, items, created_at, day_templates(name)")
      .eq("family_id", familyId)
      .order("created_at", { ascending: false })
      .limit(40),
    loadTemplateInsights(familyId, mode).catch((err) => {
      console.warn("[templateAutoUpdate] insights failed", err);
      return [] as TemplateInsightView[];
    }),
  ]);
  const tplName = (r: any) => (Array.isArray(r.day_templates) ? r.day_templates[0]?.name : r.day_templates?.name) ?? "";
  const entries: TemplateAutoUpdateEntry[] = ((data ?? []) as any[]).map((r) => ({
    demoExample: familyId === DEMO_SANDBOX_FAMILY_ID && r.demo_example?.synthetic === true,
    id: r.id,
    templateId: r.template_id,
    templateName: tplName(r),
    status: r.status,
    mode: normalizeAutoUpdateMode(r.mode),
    daysSeen: r.days_seen ?? 0,
    removed: r.removed ?? [],
    added: r.added ?? [],
    moved: r.moved ?? [],
    seenAt: r.seen_at,
    createdAt: r.created_at,
    revertedAt: r.reverted_at,
  }));
  const snapshots: TemplateSnapshot[] = ((snaps ?? []) as any[]).map((r) => ({
    id: r.id,
    templateId: r.template_id,
    templateName: tplName(r),
    reason: r.reason,
    itemCount: r.item_count ?? 0,
    preview: ((r.items ?? []) as SnapshotItem[])
      .filter((i) => !i.parentId)
      .sort((a, b) => a.position - b.position)
      .slice(0, 12)
      .map((i) => ({ conceptKey: i.conceptKey, label: i.label })),
    createdAt: r.created_at,
  }));
  return { mode, approval, entries, snapshots, unseenCount: entries.filter((e) => (e.status === "applied" || e.status === "proposed") && !e.seenAt).length, insights };
}

export async function acknowledgeTemplateAutoUpdates(familyId: string, ids?: string[]) {
  let q = (supabaseAdmin as any)
    .from("template_auto_updates")
    .update({ seen_at: new Date().toISOString() })
    .eq("family_id", familyId)
    .is("seen_at", null);
  if (ids?.length) q = q.in("id", ids);
  await q;
}

export async function revertTemplateAutoUpdate(familyId: string, userId: string, id: string) {
  const client = supabaseAdmin as any;
  if (await changeDemoExample(familyId, id, "revert")) return;
  const { data: row } = await client
    .from("template_auto_updates")
    .select("id, template_id, status, removed, added, moved")
    .eq("id", id)
    .eq("family_id", familyId)
    .maybeSingle();
  if (!row || row.status !== "applied") return;
  const restore = ((row.removed ?? []) as AutoUpdateRemoved[]).flatMap((r) => r.itemIds ?? []);
  const drop = ((row.added ?? []) as AutoUpdateAdded[]).map((a) => a.itemId).filter(Boolean);
  const now = new Date().toISOString();
  if (restore.length) await client.from("planned_day_items").update({ is_deleted: false, deleted_at: null, deletion_reason: null }).in("id", restore).eq("family_id", familyId);
  if (drop.length) await client.from("planned_day_items").update({ is_deleted: true, deleted_at: now, deletion_reason: "template_auto_update_revert" }).in("id", drop).eq("family_id", familyId);
  // Re-pack positions in their current order (restored rows keep their old slot),
  // moved rows go back right after the row they followed before.
  const rows = (await loadTemplateItems(familyId, row.template_id)).filter((i) => !i.parent_item_id);
  const order = revertMovedOrder(rows.map((r) => r.id), (row.moved ?? []) as AutoUpdateMoved[]);
  const byRowId = new Map(rows.map((r) => [r.id, r]));
  await Promise.all(order.map((rid, idx) => (byRowId.get(rid)?.position === idx ? null : client.from("planned_day_items").update({ position: idx }).eq("id", rid).eq("family_id", familyId))));
  await client.from("template_auto_updates").update({ status: "reverted", reverted_at: now, reverted_by: userId, seen_at: now }).eq("id", id);
}

export async function setTemplateAutoUpdateMode(familyId: string, mode: AutoUpdateMode) {
  const { error } = await (supabaseAdmin as any).from("family_settings")
    .update({ template_auto_update_mode: mode, template_auto_update_last_run_on: null })
    .eq("family_id", familyId);
  if (error) throw new Error(error.message);
}

/** Only synthetic sandbox entries use exact reversible patches; real families keep the normal updater. */
async function changeDemoExample(familyId: string, id: string, action: "accept" | "revert") {
  if (familyId !== DEMO_SANDBOX_FAMILY_ID) return false;
  const { data, error } = await (supabaseAdmin as any).rpc("set_demo_template_update_state", { p_id: id, p_action: action });
  if (error) throw new Error(error.message);
  return data === true;
}

/**
 * Prepared days (today + the two look-ahead days) that use this template and
 * that no parent touched follow the update at once; edited days stay as they
 * are. Every day the update concerns gets the bear note mark.
 */
async function refreshUntouchedDays(familyId: string, templateId: string, entryId: string, acknowledgedAt: string | null = null) {
  const client = supabaseAdmin as any;
  const userId = await getFirstFamilyAdminUserId(familyId);
  if (!userId) return;
  const today = elijaDayKey();
  for (const date of [today, addDaysIso(today, 1), addDaysIso(today, 2)]) {
    const resolved = await resolveDayTypeForDate(familyId, date);
    if ((await resolveTemplateIdForDate(familyId, date, resolved.dayType)) !== templateId) continue;
    const { data: day } = await client
      .from("planned_days")
      .select("id, is_locked, cleared_at, metadata")
      .eq("family_id", familyId)
      .eq("plan_date", date)
      .eq("is_deleted", false)
      .maybeSingle();
    if (!day?.id || day.is_locked || day.cleared_at) continue;
    const { data: rows } = await client
      .from("planned_day_items")
      .select("source, is_deleted, deletion_reason, completed_at, child_vetoed_at")
      .eq("planned_day_id", day.id);
    if (!rows?.length || !isDayUntouchedByParent(rows)) continue;
    await applyTemplateHardOverwriteAsService(familyId, userId, date, templateId);
    await syncDuePromisesForDate(familyId, date).catch(() => 0);
    const { data: fresh } = await client.from("planned_days").select("metadata").eq("id", day.id).maybeSingle();
    await client.from("planned_days").update({ metadata: mergeDayAutoUpdateMark(fresh?.metadata ?? day.metadata, entryId, acknowledgedAt) }).eq("id", day.id);
  }
}

/** Bear note for one day: which updates rebuilt it and whether the plan view already took note. */
export async function getDayAutoUpdateMark(familyId: string, planDate: string) {
  const { data } = await (supabaseAdmin as any)
    .from("planned_days")
    .select("metadata")
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  return readDayAutoUpdateMark(data?.metadata);
}

export type DayAutoUpdateHorizonDay = {
  date: string;
  /** 0 = today, 1 = tomorrow, 2 = the day after. */
  offset: number;
  templateId: string | null;
  templateName: string | null;
  mark: DayAutoUpdateMark | null;
};

/** Everything the bear needs to say something true about ONE day's template. */
export type DayAutoUpdateStatus = {
  planDate: string;
  today: string;
  weekday: string;
  kind: DayKind;
  templateId: string | null;
  templateName: string | null;
  mode: AutoUpdateMode;
  approval: AutoUpdateApproval;
  /** The check already ran for today (once per family day). */
  checkedToday: boolean;
  mark: DayAutoUpdateMark | null;
  /** Real days of this kind the check reads right now (archetype memory). */
  daysSeen: number;
  minDays: number;
  /** Share of template steps those days kept (0..1), null without data. */
  adherence: number | null;
  oldestDate: string | null;
  /** The memory reached behind the calendar window (holidays in between). */
  reachedBack: boolean;
  /** Today and the two prepared days, for hopping between day reviews. */
  horizon: DayAutoUpdateHorizonDay[];
};

export async function getDayAutoUpdateStatus(familyId: string, planDate: string): Promise<DayAutoUpdateStatus> {
  const client = supabaseAdmin as any;
  const today = elijaDayKey();
  const horizonDates = [today, addDaysIso(today, 1), addDaysIso(today, 2)];
  const [{ mode, approval, lastRunOn }, templates, { data: dayRows }] = await Promise.all([
    loadMode(familyId),
    loadTemplates(familyId),
    client
      .from("planned_days")
      .select("plan_date, day_type, template_id, metadata")
      .eq("family_id", familyId)
      .eq("is_deleted", false)
      .in("plan_date", [...new Set([planDate, ...horizonDates])]),
  ]);
  const activeIds = new Set(templates.map((t) => t.id));
  const nameOf = new Map(templates.map((t) => [t.id, t.name]));
  const byDate = new Map(((dayRows ?? []) as any[]).map((r) => [r.plan_date as string, r]));

  const row = byDate.get(planDate);
  const dayType = (row?.day_type as string | undefined) ?? (await resolveDayTypeForDate(familyId, planDate)).dayType;
  const explicit = row?.template_id && activeIds.has(row.template_id) ? (row.template_id as string) : null;
  const templateId = explicit ?? (await resolveTemplateIdForDate(familyId, planDate, dayType as any));
  const activeTemplateId = templateId && activeIds.has(templateId) ? templateId : null;

  const th = AUTO_UPDATE_THRESHOLDS[mode === "off" ? "standard" : mode];
  const observed = activeTemplateId
    ? ((await loadObservedDays(familyId, templates, th, today, [activeTemplateId]).catch(() => new Map<string, ObservedDay[]>())).get(activeTemplateId) ?? [])
    : [];

  return {
    planDate,
    today,
    weekday: weekdayOf(planDate),
    kind: dayKindFor(dayType, weekdayOf(planDate)),
    templateId: activeTemplateId,
    templateName: activeTemplateId ? (nameOf.get(activeTemplateId) ?? null) : null,
    mode,
    approval,
    checkedToday: lastRunOn === today,
    mark: readDayAutoUpdateMark(row?.metadata),
    daysSeen: observed.length,
    minDays: th.minDays,
    adherence: templateAdherence(observed),
    oldestDate: observed.length ? observed[observed.length - 1].date : null,
    reachedBack: reachedBehindWindow(observed, today, th.windowDays),
    horizon: horizonDates.map((date, offset) => {
      const r = byDate.get(date);
      const id = r?.template_id && activeIds.has(r.template_id) ? (r.template_id as string) : null;
      return { date, offset, templateId: id, templateName: id ? (nameOf.get(id) ?? null) : null, mark: readDayAutoUpdateMark(r?.metadata) };
    }),
  };
}

export async function acknowledgeDayAutoUpdateInPlan(familyId: string, planDate: string) {
  const client = supabaseAdmin as any;
  const { data } = await client.from("planned_days").select("id, metadata").eq("family_id", familyId).eq("plan_date", planDate).eq("is_deleted", false).maybeSingle();
  const mark = readDayAutoUpdateMark(data?.metadata);
  if (!data?.id || !mark) return;
  const meta = { ...(data.metadata ?? {}), template_auto_update: { ids: mark.ids, acked_in_plan_at: new Date().toISOString() } };
  await client.from("planned_days").update({ metadata: meta }).eq("id", data.id);
}
