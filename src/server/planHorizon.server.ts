/**
 * Plan hub horizon: the next days at a glance — day kind (school, weekend,
 * holidays), how full each day is, which template shaped it and whether the
 * bear left a note. Read-only.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { elijaDayKey } from "@/lib/time/berlinNow";
import { addDaysIso } from "@/lib/planner/today";
import {
  readDayAutoUpdateMark,
  showDayAutoUpdateBubble,
} from "@elija-os/core/planner/autoUpdateDayRefresh";
import {
  dayKindFor,
  readTemplatePickNote,
  shouldShowTemplatePickNote,
  weekdayOf,
  type DayKind,
} from "@elija-os/core/planner/templateLearning";

import {
  computeAutoDayType,
  loadFamilyAutomationSettings,
  type HolidayKind,
} from "./planner/dayResolver.server";

export type HorizonDay = {
  date: string;
  offset: number;
  dayType: string;
  kind: DayKind;
  holidayKind: HolidayKind | null;
  holidayName: string | null;
  itemCount: number;
  templateName: string | null;
  bearNote: boolean;
};

export async function getPlanHorizon(
  familyId: string,
  dayCount: number,
): Promise<{ today: string; autoPrepare: boolean; days: HorizonDay[] }> {
  const client = supabaseAdmin as any;
  const today = elijaDayKey();
  const from = addDaysIso(today, 1);
  const to = addDaysIso(today, dayCount);
  const settings = await loadFamilyAutomationSettings(familyId);
  const [{ data: dayRows }, { data: calRows }, { data: prepRow }] = await Promise.all([
    client
      .from("planned_days")
      .select("id, plan_date, day_type, template_id, metadata")
      .eq("family_id", familyId)
      .eq("is_deleted", false)
      .gte("plan_date", from)
      .lte("plan_date", to),
    client
      .from("calendar_days")
      .select("date, kind, name")
      .eq("region_code", settings.regionCode)
      .eq("is_deleted", false)
      .gte("date", from)
      .lte("date", to),
    client
      .from("family_settings")
      .select("proactive_prep_enabled")
      .eq("family_id", familyId)
      .eq("is_deleted", false)
      .maybeSingle(),
  ]);
  const days = (dayRows ?? []) as Array<{
    id: string;
    plan_date: string;
    day_type: string;
    template_id: string | null;
    metadata: unknown;
  }>;
  const byDate = new Map(days.map((d) => [d.plan_date, d]));
  const counts = new Map<string, number>();
  const templateIds = [...new Set(days.map((d) => d.template_id).filter(Boolean))] as string[];
  const [{ data: items }, { data: tplRows }] = await Promise.all([
    days.length
      ? client
          .from("planned_day_items")
          .select("planned_day_id")
          .eq("family_id", familyId)
          .eq("is_deleted", false)
          .eq("is_routine", false)
          .in(
            "planned_day_id",
            days.map((d) => d.id),
          )
          // Horizon is at most a week: far below the Data API's 1000-row cap.
          .limit(1000)
      : Promise.resolve({ data: [] }),
    templateIds.length
      ? client.from("day_templates").select("id, name").in("id", templateIds)
      : Promise.resolve({ data: [] }),
  ]);
  for (const r of (items ?? []) as Array<{ planned_day_id: string }>)
    counts.set(r.planned_day_id, (counts.get(r.planned_day_id) ?? 0) + 1);
  const names = new Map(
    ((tplRows ?? []) as Array<{ id: string; name: string }>).map((t) => [t.id, t.name]),
  );
  const calendar = new Map<string, { kind: HolidayKind; name: string | null }>();
  for (const c of (calRows ?? []) as Array<{
    date: string;
    kind: HolidayKind;
    name: string | null;
  }>) {
    const prev = calendar.get(c.date);
    // A public holiday inside school holidays reads as the public holiday.
    if (!prev || c.kind === "public_holiday") calendar.set(c.date, { kind: c.kind, name: c.name });
  }

  const out: HorizonDay[] = [];
  for (let offset = 1; offset <= dayCount; offset += 1) {
    const date = addDaysIso(today, offset);
    const row = byDate.get(date);
    const cal = calendar.get(date) ?? null;
    const holidayKind = cal && cal.kind !== "regular" ? cal.kind : null;
    const dayType = row?.day_type ?? computeAutoDayType(cal, settings.autoHolidayDayType);
    const note = readTemplatePickNote(row?.metadata);
    const mark = readDayAutoUpdateMark(row?.metadata);
    out.push({
      date,
      offset,
      dayType,
      kind: dayKindFor(dayType, weekdayOf(date)),
      holidayKind,
      holidayName: holidayKind ? (cal?.name ?? null) : null,
      itemCount: row ? (counts.get(row.id) ?? 0) : 0,
      templateName: row?.template_id
        ? (names.get(row.template_id) ?? null)
        : (note?.templateName ?? null),
      bearNote: shouldShowTemplatePickNote(note) || showDayAutoUpdateBubble(mark, "plan"),
    });
  }
  return {
    today,
    autoPrepare:
      (prepRow as { proactive_prep_enabled?: boolean | null } | null)?.proactive_prep_enabled !==
      false,
    days: out,
  };
}
