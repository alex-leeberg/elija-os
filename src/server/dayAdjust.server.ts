/**
 * "Heute anders" (PO 2026-11-19): correct today's day type and/or switch the
 * rest of today to another template. The past is never touched; the decision
 * of what stays lives only in `planSwitchFromNow`.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { berlinMinutesOfDay, elijaDayKey } from "@/lib/time/berlinNow";
import { planSwitchFromNow } from "@elija-os/core/planner/dayAdjust";
import { writeTemplatePickNote } from "@elija-os/core/planner/templateLearning";

import { getVerifiedAdminFamily, setPlannedDayType, type DayType } from "./plannerSync.server";

const COLS =
  "id, position, day_segment, start_time, end_time, activity_concept_id, concept_key, label, symbol, min_duration_seconds, estimated_duration_minutes, start_time_is_fixed, is_routine, routine_color, parent_item_id, is_locked, energy_delta";

export async function adjustToday(
  accessToken: string,
  input: { planDate: string; dayType?: DayType; templateId?: string },
): Promise<{ ok: true; removed: number; inserted: number; templateName?: string }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (input.planDate !== elijaDayKey()) throw new Error("day-adjust-only-today");
  if (input.dayType) await setPlannedDayType(accessToken, { planDate: input.planDate, dayType: input.dayType });
  if (!input.templateId) return { ok: true, removed: 0, inserted: 0 };

  const client = supabaseAdmin as any;
  const { data: day } = await client
    .from("planned_days").select("id, metadata")
    .eq("family_id", admin.familyId).eq("plan_date", input.planDate).eq("is_deleted", false).maybeSingle();
  if (!day?.id) throw new Error("day-adjust-no-day");
  const { data: tpl } = await client
    .from("day_templates").select("id, name, metadata")
    .eq("id", input.templateId).eq("family_id", admin.familyId).eq("is_deleted", false).maybeSingle();
  if (!tpl) throw new Error("template-not-found");

  const [{ data: rows }, { data: tRows }] = await Promise.all([
    client.from("planned_day_items")
      .select("id, parent_item_id, start_time, completed_at, child_vetoed_at, is_locked, start_time_is_fixed, source, position, status, concept_key, label")
      .eq("planned_day_id", day.id).eq("is_deleted", false),
    client.from("planned_day_items").select(COLS)
      .eq("template_id", input.templateId).eq("family_id", admin.familyId).eq("is_deleted", false)
      .order("position", { ascending: true }),
  ]);
  const existing = (rows ?? []) as any[];
  const template = (tRows ?? []) as any[];
  const plan = planSwitchFromNow(
    existing.map((r) => ({
      id: r.id, parentId: r.parent_item_id ?? null, startTime: r.start_time ? String(r.start_time) : null,
      completedAt: r.completed_at, vetoedAt: r.child_vetoed_at, isLocked: !!r.is_locked,
      startTimeIsFixed: !!r.start_time_is_fixed, source: r.source ?? null,
      position: Number(r.position) || 0, status: r.status ?? null, conceptKey: r.concept_key ?? null, label: r.label ?? null,
    })),
    template.map((t) => ({ id: t.id, parentId: t.parent_item_id ?? null, startTime: t.start_time ? String(t.start_time) : null, conceptKey: t.concept_key ?? null, label: t.label ?? null })),
    berlinMinutesOfDay(),
  );

  if (plan.removeIds.length) {
    const { error } = await client.from("planned_day_items")
      .update({ is_deleted: true, deleted_at: new Date().toISOString(), deletion_reason: "day_adjust_from_now" })
      .in("id", plan.removeIds).eq("family_id", admin.familyId);
    if (error) throw new Error(`day-adjust-remove-failed:${error.message}`);
  }

  const wanted = new Set(plan.insertTemplateIds);
  let pos = existing.reduce((m, r) => Math.max(m, Number(r.position) || 0), 0) + 1;
  const idMap = new Map<string, string>();
  const insertRow = async (t: any, parentId: string | null) => {
    const { data: ins, error } = await client.from("planned_day_items").insert({
      planned_day_id: day.id, family_id: admin.familyId, position: pos++,
      day_segment: t.day_segment ?? "morning", start_time: t.start_time ?? null, end_time: t.end_time ?? null,
      activity_concept_id: t.activity_concept_id ?? null, concept_key: t.concept_key ?? null, label: t.label ?? "",
      symbol: t.symbol ?? null, min_duration_seconds: t.min_duration_seconds ?? 0,
      estimated_duration_minutes: t.estimated_duration_minutes ?? null, start_time_is_fixed: !!t.start_time_is_fixed,
      is_routine: !!t.is_routine, routine_color: t.routine_color ?? null, parent_item_id: parentId,
      source: "template", is_locked: !!t.is_locked, energy_delta: t.energy_delta ?? null,
      metadata: { day_adjust_from_now: true },
    }).select("id").single();
    if (error || !ins) throw new Error(`day-adjust-insert-failed:${error?.message ?? "no id"}`);
    idMap.set(t.id, ins.id);
  };
  for (const t of template) if (wanted.has(t.id) && !t.parent_item_id) await insertRow(t, null);
  for (const t of template) if (wanted.has(t.id) && t.parent_item_id) await insertRow(t, idMap.get(t.parent_item_id) ?? null);

  const flat = await client.rpc("flatten_day_routines", { p_family_id: admin.familyId, p_day_id: day.id });
  if (flat.error) console.error("[dayAdjust] flatten failed", flat.error.message);
  const norm = await client.rpc("day_flow_normalize_order", {
    p_family_id: admin.familyId, p_planned_day_id: day.id, p_actor_user_id: admin.userId,
    p_idempotency_key: crypto.randomUUID(), p_event_type: "reordered", p_payload: { source: "day_adjust_from_now" },
  });
  if (norm.error) console.error("[dayAdjust] normalize failed", norm.error.message);
  const nowIso = new Date().toISOString();
  await client.from("planned_days").update({
    template_id: input.templateId, updated_by: admin.userId,
    metadata: writeTemplatePickNote({ ...(day.metadata ?? {}), day_adjust: { at: nowIso, templateName: tpl.name ?? "", removed: plan.removeIds.length, inserted: idMap.size } }, {
      templateId: input.templateId, templateName: tpl.name ?? "", match: "exact",
      learned: Boolean(tpl.metadata?.learned), ambiguous: false, alternatives: [], by: "parent",
      learnedFromDate: null, pickedAt: nowIso, ackedAt: nowIso,
    }),
  }).eq("id", day.id);
  return { ok: true, removed: plan.removeIds.length, inserted: idMap.size, templateName: tpl.name ?? "" };
}
