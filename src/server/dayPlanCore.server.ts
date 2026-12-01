/**
 * Centralized planning server — wraps Supabase IO around the pure dayEngine.
 *
 * Exposes the three core operations every UI surface must use:
 *  - applyTemplateHardOverwrite  (Rule 1)
 *  - aiFillGaps                  (Rule 2)
 *  - ensureBackboneBeforeAi      (Rule 3)
 *
 * Writes ONLY to `planned_days` + `planned_day_items` (Store B).
 * Never touches `planner_items` (Store A) — that's the entire point.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
import { aiGatewayFetch, AI_CHAT_URL } from "@/server/aiGateway.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertSandboxAllowed } from "@/server/demoSandbox.server";
import { DEMO_MASTER_FAMILY_ID } from "@/lib/demo/sandboxPolicy";
import {
  computeHardOverwrite,
  deriveGapWindows,
  needsBackbone,
  planAiGapInsert,
  type EngineItem,
  type GapWindow,
  type TemplateBackboneItem,
} from "@/lib/planner/dayEngine";
import {
  collectSuppressionMapByParentConceptKey,
  isChildConceptSuppressed,
} from "@/lib/planner/childSuppression";
import {
  selectClearDayRows,
  type ClearDayMode,
} from "@elija-os/core/planner/clearDaySelection";
import { berlinMinutesOfDay, elijaDayKey } from "@/lib/time/berlinNow";
import { writeTemplatePickNote, type DayTemplatePickNote } from "@elija-os/core/planner/templateLearning";


import { getVerifiedAdminFamily } from "./plannerSync.server";
import { composeSystemPrompt } from "./aiCore.server";
import { buildChildProfileBlock, getActiveChildProfile } from "./childProfile.server";
import { resolveDayTemplate } from "./dayTemplates.server";
import { getEnergyLedgerStateAsService } from "./energyLedger.server";
import { buildEnergyBudgetBlock } from "@elija-os/core/energy/budgetPrompt";
import {
  deriveEnergyStep,
  deltaFromStep,
  type CognitiveLoadField,
  type EnergyImpactField,
} from "@elija-os/core/energy/impactScale";

// Agentic Heart Overhaul D — gap filling is well-bounded; flash-lite suffices.
const AI_GAP_MODEL = "google/gemini-2.5-flash-lite";

type PlannedDayItemRow = {
  id: string;
  position: number | null;
  day_segment: string | null;
  start_time: string | null;
  end_time: string | null;
  estimated_duration_minutes: number | null;
  activity_concept_id: string | null;
  concept_key: string | null;
  label: string;
  symbol: string | null;
  min_duration_seconds: number | null;
  start_time_is_fixed: boolean | null;
  is_routine: boolean | null;
  parent_item_id: string | null;
  is_locked: boolean | null;
  completed_at: string | null;
  source: string | null;
  metadata: Record<string, unknown> | null;
};

function rowToEngineItem(row: PlannedDayItemRow): EngineItem {
  return {
    id: row.id,
    position: row.position ?? 0,
    startTime: row.start_time ? row.start_time.slice(0, 5) : null,
    endTime: row.end_time ? row.end_time.slice(0, 5) : null,
    estimatedDurationMinutes: row.estimated_duration_minutes ?? undefined,
    minDurationSeconds: row.min_duration_seconds ?? undefined,
    source: (row.source as EngineItem["source"]) ?? null,
    isLocked: row.is_locked ?? false,
    startTimeIsFixed: row.start_time_is_fixed ?? false,
    isRoutine: row.is_routine ?? false,
    parentItemId: row.parent_item_id ?? null,
    completedAt: row.completed_at ?? null,
    label: row.label,
  };
}



async function getOrCreatePlannedDay(
  familyId: string,
  userId: string,
  planDate: string,
): Promise<{ id: string; isLocked: boolean }> {
  const client = supabaseAdmin as any;
  // List ALL live rows for (family_id, plan_date) — there should be exactly
  // one (partial unique index guarantees this going forward), but legacy
  // duplicates may still exist for older days. Collapse them defensively:
  // keep the newest, soft-delete the rest.
  const { data: rows } = await client
    .from("planned_days")
    .select("id, is_locked, created_at")
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .order("created_at", { ascending: false });
  const list = (rows ?? []) as Array<{ id: string; is_locked: boolean | null; created_at: string }>;
  if (list.length > 0) {
    const survivor = list[0];
    if (list.length > 1) {
      const stale = list.slice(1).map((r) => r.id);
      await client
        .from("planned_days")
        .update({ is_deleted: true, updated_by: userId })
        .in("id", stale);
      await logAudit(familyId, userId, "planned_day_duplicate_collapsed", {
        plan_date: planDate,
        survivor_id: survivor.id,
        collapsed_ids: stale,
      });
    }
    return { id: survivor.id, isLocked: !!survivor.is_locked };
  }

  const { data: inserted, error } = await client
    .from("planned_days")
    .insert({
      family_id: familyId,
      plan_date: planDate,
      status: "draft",
      source: "manual",
      created_by: userId,
      updated_by: userId,
    })
    .select("id")
    .single();
  if (error || !inserted) {
    throw new Error(`planned-day-create-failed: ${error?.message ?? "unknown"}`);
  }
  return { id: inserted.id as string, isLocked: false };
}

async function loadDayItems(plannedDayId: string): Promise<PlannedDayItemRow[]> {
  const client = supabaseAdmin as any;
  const { data, error } = await client
    .from("planned_day_items")
    .select(
      "id, position, day_segment, start_time, end_time, estimated_duration_minutes, activity_concept_id, concept_key, label, symbol, min_duration_seconds, start_time_is_fixed, is_routine, parent_item_id, is_locked, completed_at, source, metadata",
    )
    .eq("planned_day_id", plannedDayId)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  if (error) throw new Error(`planned-day-items-load-failed: ${error.message}`);
  return (data ?? []) as PlannedDayItemRow[];
}

async function logAudit(
  familyId: string,
  userId: string,
  action: string,
  metadata: Record<string, unknown>,
) {
  await (supabaseAdmin as any).from("audit_events").insert({
    family_id: familyId,
    actor_user_id: userId,
    action,
    entity_table: "planned_day_items",
    entity_id: null,
    before: null,
    after: null,
    metadata,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// clearPlannedDayAsService — standalone "radical wipe" used by:
//   • the Clear Day button
//   • applyTemplateHardOverwrite (calls this first, then inserts backbone)
//
// Soft-deletes every item on planDate EXCEPT:
//   • source === 'calendar'            (always preserved)
//   • dayClass === 'today' && completed_at !== null  (preserved on today)
//
// With `mode: "purge"` only calendar rows survive: veto tombstones are
// un-stamped and the day's kid-talker messages are dismissed too, so curating
// the Demo Master really starts from an empty day instead of inheriting
// yesterday's protocol.
//
// Detaches sacred children whose parent is in the delete set so the FK never
// dangles. Returns deleted + orphan-detached counts.
// ─────────────────────────────────────────────────────────────────────────────

export type ClearPlannedDayResult = {
  ok: true;
  planDate: string;
  deletedCount: number;
  orphansDetachedCount: number;
  preservedCount: number;
  dayClass: "today" | "future";
  /** Veto tombstones un-stamped (purge only). */
  vetoesClearedCount: number;
  /** Kid-talker messages dismissed with the day (purge only). */
  messagesClearedCount: number;
};

export async function clearPlannedDayAsService(
  familyId: string,
  userId: string,
  planDate: string,
  mode: ClearDayMode = "protect-past",
): Promise<ClearPlannedDayResult> {
  const client = supabaseAdmin as any;
  const { id: plannedDayId, isLocked } = await getOrCreatePlannedDay(
    familyId,
    userId,
    planDate,
  );
  if (isLocked) throw new Error("planned-day-locked");

  const todayISO = elijaDayKey();
  const dayClass: "today" | "future" = planDate <= todayISO ? "today" : "future";

  // In the Demo Master, "clear" is always curation: the day is hand-built from
  // scratch afterwards and the sandbox mirrors it 1:1, so nothing may survive.
  const effectiveMode: ClearDayMode =
    familyId === DEMO_MASTER_FAMILY_ID ? "purge" : mode;

  const rows = await loadDayItems(plannedDayId);
  const { deleteIds, sacredIds, orphanIds } = selectClearDayRows(
    rows.map((r) => ({
      id: r.id,
      source: r.source,
      completedAt: r.completed_at,
      parentItemId: r.parent_item_id,
    })),
    dayClass,
    effectiveMode,
  );

  // Detach orphans FIRST so the FK never points at a tombstone.
  // NOTE: planned_day_items has no `updated_by` column — do not set it.
  void userId;
  if (orphanIds.length) {
    const { error } = await client
      .from("planned_day_items")
      .update({ parent_item_id: null })
      .in("id", orphanIds);
    if (error) throw new Error(`clear-day-orphan-detach-failed: ${error.message}`);
  }

  let deletedCount = 0;
  if (deleteIds.length) {
    const { data, error } = await client
      .from("planned_day_items")
      .update({
        is_deleted: true,
        deletion_reason: effectiveMode === "purge" ? "clear_day_purge" : "clear_day",
      })
      .eq("planned_day_id", plannedDayId)
      .eq("family_id", familyId)
      .in("id", deleteIds)
      .select("id");
    if (error) throw new Error(`clear-day-delete-failed: ${error.message}`);
    deletedCount = (data ?? []).length;
  }

  // Purge also removes the two things a soft delete leaves visible in the
  // protocol view: veto tombstones (already `is_deleted`, still rendered) and
  // the child's sentences about this day.
  let vetoesClearedCount = 0;
  let messagesClearedCount = 0;
  if (effectiveMode === "purge") {
    const { data: vetoed } = await client
      .from("planned_day_items")
      .update({ child_vetoed_at: null })
      .eq("planned_day_id", plannedDayId)
      .eq("family_id", familyId)
      .not("child_vetoed_at", "is", null)
      .select("id");
    vetoesClearedCount = (vetoed ?? []).length;

    const { data: msgs } = await client
      .from("agent_notifications")
      .update({ status: "acknowledged", acknowledged_at: new Date().toISOString() })
      .eq("family_id", familyId)
      .eq("channel", "web")
      .is("acknowledged_at", null)
      .gte("created_at", `${planDate}T00:00:00Z`)
      .lt("created_at", `${planDate}T23:59:59.999Z`)
      .select("id, metadata");
    messagesClearedCount = ((msgs ?? []) as any[]).filter(
      (m) => (m.metadata?.source ?? null) === "kid_talker",
    ).length;
  }

  // Sticky marker: stamp the planned_day so any future auto-bootstrap /
  // ensureBackbone / frontend remount sees this day as "intentionally empty"
  // and refuses to refill it. Cleared by applyTemplateHardOverwriteAsService.
  {
    const { error: stampErr } = await client
      .from("planned_days")
      .update({ cleared_at: new Date().toISOString(), updated_by: userId })
      .eq("id", plannedDayId);
    if (stampErr) throw new Error(`clear-day-stamp-failed: ${stampErr.message}`);
  }

  await logAudit(familyId, userId, "planned_day_cleared", {
    plan_date: planDate,
    mode: effectiveMode,
    deleted_count: deletedCount,
    orphans_detached_count: orphanIds.length,
    preserved_count: sacredIds.length,
    vetoes_cleared_count: vetoesClearedCount,
    messages_cleared_count: messagesClearedCount,
    day_class: dayClass,
  });

  return {
    ok: true,
    planDate,
    deletedCount,
    orphansDetachedCount: orphanIds.length,
    preservedCount: sacredIds.length,
    dayClass,
    vetoesClearedCount,
    messagesClearedCount,
  };
}


export async function clearPlannedDay(
  accessToken: string,
  planDate: string,
  mode: ClearDayMode = "protect-past",
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  return clearPlannedDayAsService(admin.familyId, admin.userId, planDate, mode);
}

// ─────────────────────────────────────────────────────────────────────────────
// setPlannedDayClearedAt — toggle the "TikTok mode" marker without wiping rows.
//   • clearedAt = ISO string → pauses auto-bootstrap / gap-fill for this day.
//   • clearedAt = null       → resumes; next refresh() will re-bootstrap.
// Does NOT delete items. The dedicated Clear Day button is the destructive op.
// ─────────────────────────────────────────────────────────────────────────────
export type SetPlannedDayClearedAtResult = {
  ok: true;
  planDate: string;
  clearedAt: string | null;
};

export async function setPlannedDayClearedAtAsService(
  familyId: string,
  userId: string,
  planDate: string,
  clearedAt: string | null,
): Promise<SetPlannedDayClearedAtResult> {
  const client = supabaseAdmin as any;
  const { id: plannedDayId } = await getOrCreatePlannedDay(familyId, userId, planDate);
  const { error } = await client
    .from("planned_days")
    .update({ cleared_at: clearedAt, updated_by: userId })
    .eq("id", plannedDayId);
  if (error) throw new Error(`set-cleared-at-failed: ${error.message}`);
  return { ok: true, planDate, clearedAt };
}

export async function setPlannedDayClearedAt(
  accessToken: string,
  planDate: string,
  clearedAt: string | null,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  return setPlannedDayClearedAtAsService(admin.familyId, admin.userId, planDate, clearedAt);
}

// ─────────────────────────────────────────────────────────────────────────────
// Rule 1 — applyTemplateHardOverwrite
// ─────────────────────────────────────────────────────────────────────────────

export type ApplyTemplateResult = {
  ok: true;
  planDate: string;
  templateId: string;
  preservedCount: number;
  deletedCount: number;
  orphansDetachedCount: number;
  insertedCount: number;
  routinesInsertedCount: number;
  tasksInsertedCount: number;
  bumpedAroundCalendarCount: number;
  /** Always 0 — radical-wipe contract forbids shifting. Kept for audit continuity. */
  shiftedByMinutes: number;
};

export async function applyTemplateHardOverwriteAsService(
  familyId: string,
  userId: string,
  planDate: string,
  templateId: string,
  options: { note?: DayTemplatePickNote } = {},
): Promise<ApplyTemplateResult> {
  const client = supabaseAdmin as any;

  // 1. Load template metadata.
  const { data: tpl, error: tplErr } = await client
    .from("day_templates")
    .select("id, family_id, name")
    .eq("id", templateId)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (tplErr || !tpl) throw new Error(`template-not-found: ${tplErr?.message ?? templateId}`);

  // 2. Load V2 template items (stored in planned_day_items WHERE template_id).
  //    The legacy `day_template_blocks` table is NOT used by the unified editor.
  const { data: tmplItemRows, error: tmplItemsErr } = await client
    .from("planned_day_items")
    .select(
      "id, position, day_segment, start_time, end_time, activity_concept_id, concept_key, label, symbol, min_duration_seconds, estimated_duration_minutes, start_time_is_fixed, is_routine, routine_color, parent_item_id, is_locked, energy_delta",
    )
    .eq("template_id", templateId)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  if (tmplItemsErr) {
    throw new Error(`template-items-load-failed: ${tmplItemsErr.message}`);
  }
  const tmplItems = (tmplItemRows ?? []) as any[];
  if (tmplItems.length === 0) {
    throw new Error(`template-empty: ${templateId}`);
  }

  // 3. Engine-shaped backbone (carry-through V2 fields via [k:string]:unknown).
  const backbone: TemplateBackboneItem[] = tmplItems.map((r) => ({
    id: r.id, // template-scoped id — used for parent_item_id remap below
    startTime: r.start_time ? String(r.start_time).slice(0, 5) : null,
    endTime: r.end_time ? String(r.end_time).slice(0, 5) : null,
    label: r.label ?? "",
    isRoutine: !!r.is_routine,
    parentItemId: r.parent_item_id ?? null,
    source: "template",
    // Carry-through for insert step:
    day_segment: r.day_segment ?? "morning",
    activity_concept_id: r.activity_concept_id ?? null,
    concept_key: r.concept_key ?? null,
    symbol: r.symbol ?? null,
    min_duration_seconds: r.min_duration_seconds ?? 0,
    estimated_duration_minutes: r.estimated_duration_minutes ?? null,
    start_time_is_fixed: !!r.start_time_is_fixed,
    routine_color: r.routine_color ?? null,
    is_locked: !!r.is_locked,
    energy_delta: r.energy_delta ?? null,
  })) as TemplateBackboneItem[];

  // 4. Load existing planned day items (pre-wipe) for engine projection.
  const { id: plannedDayId, isLocked } = await getOrCreatePlannedDay(
    familyId,
    userId,
    planDate,
  );
  // Bug 4 — Daily templates must apply even when the cron has pre-locked a
  // future planned_day. An explicit admin "apply template" tap is itself an
  // unlock intent; auto-unlock the day rather than throwing planned-day-locked
  // (which previously surfaced as a silent no-op in the drawer).
  if (isLocked) {
    const { error: unlockErr } = await client
      .from("planned_days")
      .update({ is_locked: false, updated_by: userId, updated_at: new Date().toISOString() })
      .eq("id", plannedDayId);
    if (unlockErr) {
      throw new Error(`planned-day-unlock-failed: ${unlockErr.message}`);
    }
  }
  const existingRows = await loadDayItems(plannedDayId);
  // `existing` (engine-shaped pre-wipe items) intentionally not derived —
  // see Phase 2 Bug 2 note on the engine call below.

  // 4b. Phase 5b — snapshot child-suppression tombstones BEFORE the wipe.
  //     Keyed by parent concept_key so we can re-apply onto the freshly
  //     inserted parents (whose ids change with every hard overwrite).
  const suppressionByParentConceptKey = collectSuppressionMapByParentConceptKey(
    (existingRows as any[]).map((r) => ({
      concept_key: r.concept_key ?? null,
      metadata: (r.metadata ?? null) as Record<string, unknown> | null,
      is_routine: r.is_routine ?? null,
      parent_item_id: r.parent_item_id ?? null,
    })),
  );

  // 5. Engine call — Phase 2 Bug 2: pass empty `existing` so nothing is
  //    classified as "keep". The wipe at step 6 is authoritative; every
  //    backbone item must land as an insert, in original template order, with
  //    its `parent_item_id` mapping intact. Using the pre-wipe `existing` set
  //    here previously caused routines (and randomly classified items) to be
  //    silently dropped from `result.insert`, surfacing as "spinner, no items"
  //    or "random items appear" after a template apply.
  const todayISO = elijaDayKey();
  const dayClass: "today" | "future" = planDate <= todayISO ? "today" : "future";
  const result = computeHardOverwrite([], backbone, { dayDate: planDate, dayClass });

  // 6. RADICAL WIPE — delegated to the dedicated clear service. This is the
  //    single source of truth for "what survives a wipe": calendar items
  //    (always) + completed items on today. Orphan detach is handled inside.
  const clearResult = await clearPlannedDayAsService(familyId, userId, planDate);


  // 7. Insert backbone — parents first (so children can resolve new parent ids).
  //    Use projected start times from result.insert (which preserves carry-through).
  const basePos = result.keep.length;
  const parents = result.insert.filter((it) => !(it as any).parentItemId);
  const children = result.insert.filter((it) => (it as any).parentItemId);
  const tmplIdMap = new Map<string, string>();
  // Map template-scoped parent id → parent concept_key (for suppression lookup
  // when iterating children).
  const tmplIdToParentConceptKey = new Map<string, string>();
  let pos = basePos;
  let insertedCount = 0;
  let routinesInsertedCount = 0;
  let tasksInsertedCount = 0;
  let suppressedChildSkippedCount = 0;

  for (const p of parents) {
    const anyP = p as any;
    const isRoutine = !!(p as any).isRoutine;
    const parentConceptKey: string | null = anyP.concept_key ?? null;
    // Phase 5b — re-stamp suppression onto the freshly inserted parent so the
    // tombstone survives the hard overwrite and remains durable across devices.
    const suppressedList = parentConceptKey
      ? suppressionByParentConceptKey.get(parentConceptKey) ?? []
      : [];
    // NOTE: planned_day_items.metadata is NOT NULL with no default — always
    // pass an object (Phase 2 Bug 2 root cause).
    const parentMetadata: Record<string, unknown> =
      suppressedList.length > 0
        ? { suppressed_child_concept_keys: suppressedList }
        : {};
    const { data: ins, error } = await client
      .from("planned_day_items")
      .insert({
        planned_day_id: plannedDayId,
        family_id: familyId,
        position: pos++,
        day_segment: anyP.day_segment ?? "morning",
        start_time: p.startTime ?? null,
        end_time: p.endTime ?? null,
        activity_concept_id: anyP.activity_concept_id ?? null,
        concept_key: parentConceptKey,
        label: p.label ?? "",
        symbol: anyP.symbol ?? null,
        min_duration_seconds: anyP.min_duration_seconds ?? 0,
        estimated_duration_minutes: anyP.estimated_duration_minutes ?? null,
        start_time_is_fixed: !!anyP.start_time_is_fixed,
        is_routine: isRoutine,
        routine_color: anyP.routine_color ?? null,
        source: "template",
        is_locked: !!anyP.is_locked,
        energy_delta: anyP.energy_delta ?? null,
        metadata: parentMetadata,
      })
      .select("id")
      .single();
    if (error || !ins) {
      throw new Error(`template-overwrite-parent-insert-failed: ${error?.message ?? "missing inserted id"}`);
    }
    if (anyP.id) {
      tmplIdMap.set(anyP.id as string, ins.id as string);
      if (parentConceptKey) {
        tmplIdToParentConceptKey.set(anyP.id as string, parentConceptKey);
      }
    }
    insertedCount++;
    if (isRoutine) routinesInsertedCount++;
    else tasksInsertedCount++;
  }

  for (const c of children) {
    const anyC = c as any;
    const oldParent = (c as any).parentItemId as string | null;
    const newParent = oldParent ? tmplIdMap.get(oldParent) ?? null : null;
    const parentConceptKey = oldParent
      ? tmplIdToParentConceptKey.get(oldParent) ?? null
      : null;
    const childConceptKey: string | null = anyC.concept_key ?? null;
    // Phase 5b — skip children the user previously tombstoned on this parent.
    if (
      isChildConceptSuppressed(
        parentConceptKey,
        childConceptKey,
        suppressionByParentConceptKey,
      )
    ) {
      suppressedChildSkippedCount++;
      continue;
    }
    const { error } = await client.from("planned_day_items").insert({
      planned_day_id: plannedDayId,
      family_id: familyId,
      position: pos++,
      day_segment: anyC.day_segment ?? "morning",
      start_time: c.startTime ?? null,
      end_time: c.endTime ?? null,
      activity_concept_id: anyC.activity_concept_id ?? null,
      concept_key: childConceptKey,
      label: c.label ?? "",
      symbol: anyC.symbol ?? null,
      min_duration_seconds: anyC.min_duration_seconds ?? 0,
      estimated_duration_minutes: anyC.estimated_duration_minutes ?? null,
      start_time_is_fixed: !!anyC.start_time_is_fixed,
      parent_item_id: newParent,
      is_routine: !!(c as any).isRoutine,
      routine_color: anyC.routine_color ?? null,
      source: "template",
      is_locked: !!anyC.is_locked,
      energy_delta: anyC.energy_delta ?? null,
      metadata: {},
    });
    if (error) {
      throw new Error(`template-overwrite-child-insert-failed: ${error.message}`);
    }
    insertedCount++;
    tasksInsertedCount++; // routine children count as tasks within the plate
  }

  if (insertedCount + suppressedChildSkippedCount !== backbone.length) {
    throw new Error(
      `template-overwrite-insert-count-mismatch: expected ${backbone.length}, inserted ${insertedCount}, suppressed ${suppressedChildSkippedCount}`,
    );
  }

  const { error: flattenError } = await client.rpc("flatten_day_routines", { p_family_id: familyId, p_day_id: plannedDayId });
  if (flattenError) throw new Error(`template-routine-flatten-failed:${flattenError.message}`);
  const { error: orderError } = await client.rpc("day_flow_normalize_order", {
    p_family_id: familyId, p_planned_day_id: plannedDayId, p_actor_user_id: userId,
    p_idempotency_key: crypto.randomUUID(), p_event_type: "reordered", p_payload: { source: "template_apply" },
  });
  if (orderError) throw new Error(`template-order-failed:${orderError.message}`);

  // Template apply re-populates the day → clear the sticky "cleared" marker
  // so the backbone is treated as a normal populated day again. The day also
  // remembers which template built it (auto-update evidence, "push to future
  // days", variant ranking) and, when given, who chose it and why.
  {
    const patch: Record<string, unknown> = { cleared_at: null, template_id: templateId, updated_by: userId };
    if (options.note) {
      const { data: dayMeta } = await client.from("planned_days").select("metadata").eq("id", plannedDayId).maybeSingle();
      patch.metadata = writeTemplatePickNote(dayMeta?.metadata ?? {}, options.note);
    }
    const { error: unstampErr } = await client
      .from("planned_days")
      .update(patch)
      .eq("id", plannedDayId);
    if (unstampErr) {
      throw new Error(`template-overwrite-clear-marker-reset-failed: ${unstampErr.message}`);
    }
  }


  await logAudit(familyId, userId, "template_hard_overwrite_applied", {
    plan_date: planDate,
    template_id: templateId,
    template_name: tpl.name,
    preserved_count: clearResult.preservedCount,
    deleted_count: clearResult.deletedCount,
    orphans_detached_count: clearResult.orphansDetachedCount,
    inserted_count: insertedCount,
    routines_inserted_count: routinesInsertedCount,
    tasks_inserted_count: tasksInsertedCount,
    backbone_count: backbone.length,
    bumped_around_calendar_count: result.bumpedBackboneCount,
    shifted_by_minutes: result.shiftedByMinutes,
    suppressed_child_skipped_count: suppressedChildSkippedCount,
    day_class: dayClass,
  });

  return {
    ok: true,
    planDate,
    templateId,
    preservedCount: clearResult.preservedCount,
    deletedCount: clearResult.deletedCount,
    orphansDetachedCount: clearResult.orphansDetachedCount,
    insertedCount,
    routinesInsertedCount,
    tasksInsertedCount,
    bumpedAroundCalendarCount: result.bumpedBackboneCount,
    shiftedByMinutes: result.shiftedByMinutes,
  };
}


export async function applyTemplateHardOverwrite(
  accessToken: string,
  planDate: string,
  templateId: string,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  // A parent's own choice: the bear never rebuilds this day, and the choice
  // teaches the variant ranking for this weekday and day type.
  const { data: tpl } = await (supabaseAdmin as any)
    .from("day_templates")
    .select("name, metadata")
    .eq("id", templateId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  const nowIso = new Date().toISOString();
  return applyTemplateHardOverwriteAsService(admin.familyId, admin.userId, planDate, templateId, {
    note: {
      templateId,
      templateName: (tpl?.name as string) ?? "",
      match: "exact",
      learned: Boolean(tpl?.metadata?.learned),
      ambiguous: false,
      alternatives: [],
      by: "parent",
      learnedFromDate: null,
      pickedAt: nowIso,
      ackedAt: nowIso,
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Rule 2 — aiFillGaps (strict, INSERT-only)
//
// Hard architectural invariants:
//   1. NEVER call the legacy generateAdminPlannerDraftAsService (whole-day
//      regenerator) — that one soft-deletes the existing planned_day and
//      destroys completed/template/calendar items.
//   2. NEVER delete or update existing planned_day_items rows.
//   3. Only INSERT rows with source='ai' into the EXISTING planned_day,
//      and only inside derived gap windows (post-hoc guardrail).
// ─────────────────────────────────────────────────────────────────────────────

export type AiFillGapsResult = {
  ok: boolean;
  locked?: boolean;
  planDate: string;
  gapCount: number;
  insertedCount: number;
  rejectedOutsideGapCount: number;
  rejectedUnknownConceptCount?: number;
  unknownConceptKeys?: string[];
};

type ConceptCatalogRow = {
  id: string;
  concept_key: string;
  label: string;
  tags: string[] | null;
  default_min_duration_seconds: number | null;
  location_id: string | null;
  priority: number | null;
  energy_delta: number | null;
  energy_impact: string | null;
  cognitive_load_int: number | null;
};

type AiGapCandidate = {
  concept_key: string;
  start_time: string;
  end_time: string | null;
  rationale?: string | null;
  startTime: string;
  endTime: string | null;
};

async function loadConceptCatalog(familyId: string): Promise<ConceptCatalogRow[]> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("activity_concepts")
    .select(
      "id, concept_key, label, tags, default_min_duration_seconds, location_id, priority, energy_delta, energy_impact, cognitive_load_int",
    )
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    // Micro-steps are execution INSIDE a card, never a line of the day plan.
    .is("parent_concept_id", null)
    .order("priority", { ascending: false })
    .order("label", { ascending: true });
  return (data ?? []) as ConceptCatalogRow[];
}

/** Energy cost of a concept: explicit override, else derived from legacy fields. */
function conceptEnergyDelta(c: {
  energy_delta: number | null;
  energy_impact: string | null;
  cognitive_load_int: number | null;
}): number {
  if (typeof c.energy_delta === "number") return c.energy_delta;
  return deltaFromStep(
    deriveEnergyStep(
      (c.energy_impact ?? null) as EnergyImpactField,
      (c.cognitive_load_int ?? null) as CognitiveLoadField,
    ),
  );
}

function findNeighbour(
  walls: EngineItem[],
  gap: GapWindow,
  side: "before" | "after",
): EngineItem | null {
  const timed = walls
    .filter((w) => w.startTime)
    .map((w) => ({ w, s: Number(w.startTime!.slice(0, 2)) * 60 + Number(w.startTime!.slice(3, 5)) }))
    .sort((a, b) => a.s - b.s);
  if (side === "before") {
    let best: EngineItem | null = null;
    for (const { w, s } of timed) if (s <= gap.startMin) best = w;
    return best;
  }
  for (const { w, s } of timed) if (s >= gap.endMin) return w;
  return null;
}

function describeItem(it: EngineItem | null): string {
  if (!it) return "(none)";
  const range = `${it.startTime ?? "??:??"}–${it.endTime ?? "?"}`;
  const tags = Array.isArray((it as { tags?: string[] }).tags) ? `tags=${(it as { tags?: string[] }).tags!.join("|")}` : "";
  return `${range} ${it.label ?? ""}${tags ? ` [${tags}]` : ""}`;
}

function buildGapFillPrompt(
  planDate: string,
  gaps: GapWindow[],
  walls: EngineItem[],
  concepts: ConceptCatalogRow[],
  manualContext: string,
  energyBlock = "",
): string {
  const wallLines = walls
    .filter((w) => w.startTime)
    .map(
      (w) =>
        `- ${w.startTime ?? "??:??"}–${w.endTime ?? "?"}  ${w.label ?? ""} [${w.source ?? "?"}${w.completedAt ? "·done" : ""}]`,
    )
    .join("\n");

  // Per-gap blocks with BEFORE / AFTER neighbours — gives the model the
  // exact context it needs to propose sensible adjacent activities.
  const gapBlocks = gaps
    .map((g) => {
      const before = describeItem(findNeighbour(walls, g, "before"));
      const after = describeItem(findNeighbour(walls, g, "after"));
      return [
        `## ${g.gapId}  (${g.startHHMM}–${g.endHHMM}, ${g.endMin - g.startMin} min)`,
        `BEFORE: ${before}`,
        `AFTER:  ${after}`,
        `RULE: every proposed item MUST satisfy ${g.startHHMM} ≤ start_time AND end_time ≤ ${g.endHHMM}.`,
      ].join("\n");
    })
    .join("\n\n");

  // Concept catalog: pre-sorted by (priority DESC, label ASC) in the loader.
  // Boost items whose tags overlap any neighbour's tags so adjacent context
  // surfaces concretely; cap at 80 lines to keep prompt tight.
  const neighbourTags = new Set<string>();
  for (const g of gaps) {
    for (const side of ["before", "after"] as const) {
      const n = findNeighbour(walls, g, side);
      const ts = (n as { tags?: string[] } | null)?.tags;
      if (Array.isArray(ts)) for (const t of ts) neighbourTags.add(t);
    }
  }
  const ranked = [...concepts].sort((a, b) => {
    const aBoost = (a.tags ?? []).some((t) => neighbourTags.has(t)) ? 1 : 0;
    const bBoost = (b.tags ?? []).some((t) => neighbourTags.has(t)) ? 1 : 0;
    if (aBoost !== bBoost) return bBoost - aBoost;
    return (b.priority ?? 0) - (a.priority ?? 0);
  });
  const conceptLines = ranked
    .slice(0, 80)
    .map(
      (c) =>
        `- ${c.concept_key} · "${c.label}" · min=${c.default_min_duration_seconds ?? 0}s · energy=${
          conceptEnergyDelta(c) > 0 ? "+" : ""
        }${conceptEnergyDelta(c)} · tags=${(c.tags ?? []).join("|")}`,
    )
    .join("\n");

  return `# TASK: STRICT GAP-FILL
Fill ONLY the listed gap windows for ${planDate}.

ABSOLUTE RULES (violations are silently dropped by the server):
- Every returned item MUST satisfy gap.startMin ≤ start_time AND end_time ≤ gap.endMin for ONE of the gaps below.
- Do NOT propose anything before the earliest gap's start_time or after the latest gap's end_time.
- You may NOT modify, delete, replace, or reschedule any EXISTING item.
- Each returned item must reference a concept_key from the CONCEPTS list — unknown keys are rejected.
- start_time and end_time MUST be "HH:MM" (24h).
- Choose activities that FIT the surrounding context (the BEFORE / AFTER items per gap) — calm after a high-energy item, prep before a meal, wind-down before sleep, etc.
- Prefer calm, sensory-friendly, low-cognitive-load activities unless context says otherwise.

${energyBlock.trim() ? `${energyBlock.trim()}\n\n` : ""}${manualContext.trim() ? `# PARENT CONTEXT\n${manualContext.trim()}\n` : ""}
# EXISTING ITEMS (context only — never touch)
${wallLines || "(none)"}

# GAPS (only place to insert — each gap is bounded; respect it strictly)
${gapBlocks || "(none — return items:[])"}

# CONCEPTS (highest-priority + context-matched first)
${conceptLines}

Respond by calling the tool propose_gap_fill_items with the JSON shape it requires.`;
}

function parseGapFillToolCall(json: any): AiGapCandidate[] {
  const choice = json?.choices?.[0];
  const toolCalls = choice?.message?.tool_calls ?? [];
  for (const tc of toolCalls) {
    const name = tc?.function?.name;
    if (name !== "propose_gap_fill_items") continue;
    let args: any = {};
    try {
      args = JSON.parse(tc?.function?.arguments ?? "{}");
    } catch {
      continue;
    }
    const items = Array.isArray(args?.items) ? args.items : [];
    return items
      .map((it: any): AiGapCandidate | null => {
        const conceptKey = typeof it?.concept_key === "string" ? it.concept_key.trim() : "";
        const start = typeof it?.start_time === "string" ? it.start_time.slice(0, 5) : "";
        const end = typeof it?.end_time === "string" ? it.end_time.slice(0, 5) : null;
        if (!conceptKey || !/^\d{2}:\d{2}$/.test(start)) return null;
        return {
          concept_key: conceptKey,
          start_time: start,
          end_time: end && /^\d{2}:\d{2}$/.test(end) ? end : null,
          rationale: typeof it?.rationale === "string" ? it.rationale.slice(0, 400) : null,
          startTime: start,
          endTime: end && /^\d{2}:\d{2}$/.test(end) ? end : null,
        };
      })
      .filter((x: AiGapCandidate | null): x is AiGapCandidate => x !== null);
  }
  return [];
}

export async function aiFillGapsAsService(
  familyId: string,
  userId: string,
  planDate: string,
  opts: { manualContext?: string; fromTime?: string; toTime?: string } = {},
): Promise<AiFillGapsResult> {
  const client = supabaseAdmin as any;

  // 1. Resolve (do not delete) the existing planned_day.
  const { id: plannedDayId, isLocked } = await getOrCreatePlannedDay(
    familyId,
    userId,
    planDate,
  );
  if (isLocked) {
    return {
      ok: false,
      locked: true,
      planDate,
      gapCount: 0,
      insertedCount: 0,
      rejectedOutsideGapCount: 0,
    };
  }

  // 2. Snapshot existing items as the wall list.
  const existingRows = await loadDayItems(plannedDayId);
  const walls = existingRows.map(rowToEngineItem);

  // 3. Derive gaps (only TODAY clips by `now`; other days use full window).
  const todayISO = elijaDayKey();
  const nowMin = planDate === todayISO ? berlinMinutesOfDay() : undefined;
  const fromMin = opts.fromTime ? hhmmToMin(opts.fromTime) : undefined;
  const toMin = opts.toTime ? hhmmToMin(opts.toTime) : undefined;
  const gaps = deriveGapWindows(walls, { nowMin, fromMin, toMin });

  if (gaps.length === 0) {
    await logAudit(familyId, userId, "ai_fill_gaps", {
      plan_date: planDate,
      gap_count: 0,
      inserted_count: 0,
      rejected_outside_gap: 0,
      reason: "no_gaps",
    });
    return {
      ok: true,
      planDate,
      gapCount: 0,
      insertedCount: 0,
      rejectedOutsideGapCount: 0,
    };
  }

  // 4. Load concept catalog & call the AI gateway with a strict gap-only prompt.
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("ai-generation-not-configured");
  const [concepts, childProfile] = await Promise.all([
    loadConceptCatalog(familyId),
    getActiveChildProfile(familyId),
  ]);
  if (!concepts.length) throw new Error("planner-concepts-required");

  // Energy budget — the Bear plans inside the same account the parents see.
  let energyBlock = "";
  try {
    const ledger = await getEnergyLedgerStateAsService(familyId, planDate);
    const { data: regulatingRows } = await (supabaseAdmin as any)
      .from("activity_concepts")
      .select("label")
      .eq("family_id", familyId)
      .eq("demand_level", "regulates")
      .eq("is_deleted", false)
      .is("parent_concept_id", null)
      .limit(12);
    energyBlock = buildEnergyBudgetBlock({
      currentCharge: ledger.currentCharge,
      endCharge: ledger.endCharge,
      tippingPointLabel: ledger.tippingPointLabel,
      afterglow: ledger.tide?.afterglow ?? null,
      morningPenaltyTomorrow: ledger.tide?.morningPenaltyTomorrow ?? null,
      overheatLabel: ledger.tide?.overheatLabel ?? null,
      regulatingLabels: ((regulatingRows ?? []) as Array<{ label: string | null }>)
        .map((row) => row.label ?? "")
        .filter(Boolean),
      existing: ledger.items
        .filter((item) => !item.completedAt)
        .map((item) => ({ label: item.label, startTime: item.startTime, delta: item.delta, transitionCost: item.transitionCost ?? 0, startFeel: item.startFeel ?? null })),
    });
  } catch {
    /* energy layer is additive — planning must never fail because of it */
  }

  const taskBody = buildGapFillPrompt(
    planDate,
    gaps,
    walls,
    concepts,
    opts.manualContext ?? "",
    energyBlock,
  );
  const { prompt: systemPrompt } = await composeSystemPrompt(familyId, taskBody, {
    childProfileBlock: buildChildProfileBlock(childProfile),
  });

  const aiResponse = await aiGatewayFetch(AI_CHAT_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: AI_GAP_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Fill the gaps for ${planDate}. Return ONLY gap-fit items.` },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "propose_gap_fill_items",
            description:
              "Insert items into the listed gap windows. NEVER touch existing items.",
            parameters: {
              type: "object",
              properties: {
                items: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      concept_key: { type: "string" },
                      start_time: { type: "string" },
                      end_time: { type: "string" },
                      rationale: { type: "string" },
                    },
                    required: ["concept_key", "start_time", "end_time"],
                  },
                },
              },
              required: ["items"],
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "propose_gap_fill_items" } },
    }),
  }, { familyId, trigger: "user" });
  if (aiResponse.status === 429) throw new Error("ai-generation-rate-limited");
  if (aiResponse.status === 402) throw new Error("ai-generation-credits-required");
  if (!aiResponse.ok) {
    const detail = await aiResponse.text().catch(() => "");
    throw new Error(`ai-gap-fill-failed (${aiResponse.status}): ${detail.slice(0, 400)}`);
  }
  const rawCandidates = parseGapFillToolCall(await aiResponse.json());

  // 5. Pure write-set computation — guaranteed never to delete anything.
  const { insert: accepted, rejected, deleteIds } = planAiGapInsert(
    walls,
    gaps,
    rawCandidates,
  );
  // Type-level invariant — exists for runtime defense in depth.
  if (deleteIds.length !== 0) {
    throw new Error("ai-fill-gaps-invariant-violation: deleteIds must be empty");
  }

  // 6. INSERT accepted candidates into the EXISTING planned_day. Position
  //    appends after current rows; the timeline re-sorts by start_time anyway.
  const conceptsByKey = new Map(concepts.map((c) => [c.concept_key, c]));
  const basePos = existingRows.length;
  let rejectedUnknownConceptCount = 0;
  const unknownConceptKeys: string[] = [];
  const inserts = accepted
    .map((c, idx) => {
      const concept = conceptsByKey.get(c.concept_key);
      if (!concept) {
        rejectedUnknownConceptCount += 1;
        if (unknownConceptKeys.length < 10) unknownConceptKeys.push(c.concept_key);
        return null;
      }
      return {
        planned_day_id: plannedDayId,
        family_id: familyId,
        position: basePos + idx,
        day_segment: segmentForHHMM(c.start_time),
        start_time: c.start_time,
        end_time: c.end_time,
        activity_concept_id: concept.id,
        concept_key: concept.concept_key,
        label: concept.label,
        symbol: null,
        min_duration_seconds: concept.default_min_duration_seconds ?? 0,
        cognitive_load: null,
        location_id: concept.location_id ?? null,
        ai_rationale: c.rationale ?? null,
        source: "ai" as const,
        is_locked: false,
        start_time_is_fixed: false,
      };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);

  if (inserts.length) {
    const { error: insErr } = await client.from("planned_day_items").insert(inserts);
    if (insErr) throw new Error(`ai-gap-insert-failed: ${insErr.message}`);
  }

  await logAudit(familyId, userId, "ai_fill_gaps", {
    plan_date: planDate,
    gap_count: gaps.length,
    inserted_count: inserts.length,
    rejected_outside_gap: rejected.length,
    rejected_unknown_concept: rejectedUnknownConceptCount,
    unknown_concept_keys: unknownConceptKeys,
    raw_candidate_count: rawCandidates.length,
    from_time: opts.fromTime ?? null,
    to_time: opts.toTime ?? null,
  });

  return {
    ok: true,
    planDate,
    gapCount: gaps.length,
    insertedCount: inserts.length,
    rejectedOutsideGapCount: rejected.length,
    rejectedUnknownConceptCount,
    unknownConceptKeys,
  };
}

function hhmmToMin(hhmm: string): number {
  return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
}

function segmentForHHMM(hhmm: string): string {
  const m = hhmmToMin(hhmm);
  if (m < 10 * 60) return "morning";
  if (m < 12 * 60) return "late_morning";
  if (m < 14 * 60) return "noon";
  if (m < 18 * 60) return "afternoon";
  return "evening";
}

export async function aiFillGaps(
  accessToken: string,
  planDate: string,
  opts: { manualContext?: string; fromTime?: string; toTime?: string } = {},
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  return aiFillGapsAsService(admin.familyId, admin.userId, planDate, opts);
}

// ─────────────────────────────────────────────────────────────────────────────
// Rule 3 — ensureBackboneBeforeAi
// ─────────────────────────────────────────────────────────────────────────────

export async function ensureBackboneBeforeAiAsService(
  familyId: string,
  userId: string,
  planDate: string,
): Promise<{ ok: true; appliedTemplateId: string | null }> {
  const client = supabaseAdmin as any;
  const { data: existingDay } = await client
    .from("planned_days")
    .select("id, cleared_at")
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();

  const items: EngineItem[] = existingDay
    ? (await loadDayItems(existingDay.id as string)).map(rowToEngineItem)
    : [];

  const dayClass: "today" | "future" = planDate <= elijaDayKey() ? "today" : "future";
  const clearedAt = (existingDay as { cleared_at?: string | null } | null)?.cleared_at ?? null;
  if (!needsBackbone(items, dayClass, { clearedAt })) {
    return { ok: true, appliedTemplateId: null };
  }

  const targetDate = new Date(`${planDate}T12:00:00Z`);
  const template = await resolveDayTemplate(familyId, targetDate);
  if (!template) return { ok: true, appliedTemplateId: null };

  try {
    await applyTemplateHardOverwriteAsService(familyId, userId, planDate, template.id);
  } catch (err) {
    // A matching but empty template is no backbone — skip instead of
    // blocking the AI fill with a blank screen.
    if (err instanceof Error && err.message.startsWith("template-empty:")) {
      return { ok: true, appliedTemplateId: null };
    }
    throw err;
  }
  return { ok: true, appliedTemplateId: template.id };
}

export async function ensureBackboneBeforeAi(
  accessToken: string,
  planDate: string,
): Promise<{ ok: true; appliedTemplateId: string | null }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  return ensureBackboneBeforeAiAsService(admin.familyId, admin.userId, planDate);
}

// Convenience for the legacy default planDate.
export function todayPlanDate(): string {
  return elijaDayKey();
}
