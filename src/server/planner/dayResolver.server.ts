/**
 * Deterministic day resolver — phase "deterministic-planner-engine".
 *
 * Pure(-ish) module that owns the matrix:
 *
 *     Date (weekday) + Day Tag  →  Target Template
 *
 * AND the auto-tag computation from the cached holiday calendar
 * (`calendar_days`). Nothing in here calls the AI. Nothing in here makes a
 * decision based on user input — it is the single source of truth used by
 *   - the rolling-horizon cron (folded auto-day-type pass + template apply),
 *   - the Queue / Horizon tag pickers,
 *   - any future "what would the system have planned?" debugger.
 *
 * The IO surface is intentionally small: two thin DB-touching wrappers and a
 * handful of pure helpers that are covered by unit tests.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { DayType, DayTemplate } from "@/server/dayTemplates.server";

export const DAY_TYPES = [
  "standard",
  "holiday_home",
  "holiday_trip",
  "holiday_transit",
] as const;

export const WEEKDAY_KEYS = [
  "sun",
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
] as const;
export type WeekdayKey = (typeof WEEKDAY_KEYS)[number];

export type AutoHolidayDayType = "holiday_home" | "holiday_trip" | "holiday_transit";
export type DayTypeSource = "auto" | "manual";

export type HolidayKind = "public_holiday" | "school_holiday" | "regular";

export type CalendarDayRow = {
  region_code: string;
  date: string;
  kind: HolidayKind;
  name: string | null;
};

export type ResolvedDayType = {
  dayType: DayType;
  source: DayTypeSource;
  holidayKind: HolidayKind | null;
  holidayName: string | null;
};

// ─────────────────────────────────────────────────────────────────────────────
// Pure helpers (covered by dayResolver.test.ts)
// ─────────────────────────────────────────────────────────────────────────────

/** Returns the canonical lowercased weekday key for an ISO date (`YYYY-MM-DD`). */
export function weekdayKeyForIsoDate(iso: string): WeekdayKey {
  // Avoid TZ traps: parse as UTC noon so the host TZ never tips the date over.
  const d = new Date(`${iso}T12:00:00Z`);
  return WEEKDAY_KEYS[d.getUTCDay()];
}

/**
 * Auto-tag derivation. Given the calendar row for a date (or null) plus the
 * family's `auto_holiday_day_type` preference, return the dayType the cron
 * SHOULD assign when no manual override exists.
 *
 * NOTE: We intentionally collapse `public_holiday` and `school_holiday` into
 * the same target (per CTO decision 2026-06-09): both default to
 * `auto_holiday_day_type` (default = `holiday_home`). `holiday_trip` and
 * `holiday_transit` are strictly manual overrides.
 */
export function computeAutoDayType(
  calendarRow: Pick<CalendarDayRow, "kind"> | null,
  autoHolidayTag: AutoHolidayDayType = "holiday_home",
): DayType {
  if (!calendarRow) return "standard";
  if (calendarRow.kind === "public_holiday" || calendarRow.kind === "school_holiday") {
    return autoHolidayTag;
  }
  return "standard";
}

/**
 * Pick the matching template for `(weekday, dayType)` from a candidate list.
 *
 * Rules:
 *   1. Prefer an active template whose `dayType` matches AND whose
 *      `defaultWeekdays` contains the weekday key (`mon|tue|...`).
 *   2. If none, fall back to any active template of the same `dayType`.
 *   3. Else return null — the cron will then leave the day empty (or invoke
 *      the AI fallback iff `ai_autofill_enabled`).
 *
 * Returning null is a first-class outcome, not an error.
 */
export function pickTemplateForWeekdayAndType(
  templates: ReadonlyArray<DayTemplate>,
  weekday: WeekdayKey,
  dayType: DayType,
): DayTemplate | null {
  const ofType = templates.filter((t) => t.isActive && t.dayType === dayType);
  const exact = ofType.find((t) =>
    t.defaultWeekdays
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .includes(weekday),
  );
  if (exact) return exact;
  return ofType[0] ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// IO wrappers — service-role, used by the cron and server fns.
// ─────────────────────────────────────────────────────────────────────────────

type FamilyAutomationSettings = {
  regionCode: string;
  aiAutofillEnabled: boolean;
  autoHolidayDayType: AutoHolidayDayType;
};

export async function loadFamilyAutomationSettings(
  familyId: string,
): Promise<FamilyAutomationSettings> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("family_settings")
    .select("region_code, ai_autofill_enabled, auto_holiday_day_type")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  return {
    regionCode: (data?.region_code as string) || "DE-BY",
    aiAutofillEnabled: Boolean(data?.ai_autofill_enabled),
    autoHolidayDayType: (data?.auto_holiday_day_type as AutoHolidayDayType) || "holiday_home",
  };
}

/**
 * Single-date lookup against the cached holiday calendar. We prefer
 * `public_holiday` over `school_holiday` if both happen to be stamped on the
 * same date (a public holiday inside school holidays).
 */
export async function loadCalendarDay(
  regionCode: string,
  isoDate: string,
): Promise<CalendarDayRow | null> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("calendar_days")
    .select("region_code, date, kind, name")
    .eq("region_code", regionCode)
    .eq("date", isoDate)
    .eq("is_deleted", false);
  const rows = (data ?? []) as CalendarDayRow[];
  if (!rows.length) return null;
  return (
    rows.find((r) => r.kind === "public_holiday") ??
    rows.find((r) => r.kind === "school_holiday") ??
    rows[0]
  );
}

/**
 * High-level: resolve which `day_type` SHOULD be set on `planned_days` for
 * `(familyId, planDate)`. Honors any existing `day_type_source='manual'` row.
 */
export async function resolveDayTypeForDate(
  familyId: string,
  isoDate: string,
): Promise<ResolvedDayType> {
  const client = supabaseAdmin as any;

  // 1. Manual override always wins.
  const { data: existing } = await client
    .from("planned_days")
    .select("day_type, day_type_source")
    .eq("family_id", familyId)
    .eq("plan_date", isoDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (existing?.day_type_source === "manual" && existing?.day_type) {
    return {
      dayType: existing.day_type as DayType,
      source: "manual",
      holidayKind: null,
      holidayName: null,
    };
  }

  // 2. Auto path: holiday calendar + family preference.
  const settings = await loadFamilyAutomationSettings(familyId);
  const calendarRow = await loadCalendarDay(settings.regionCode, isoDate);
  return {
    dayType: computeAutoDayType(calendarRow, settings.autoHolidayDayType),
    source: "auto",
    holidayKind: calendarRow?.kind ?? null,
    holidayName: calendarRow?.name ?? null,
  };
}

/**
 * Resolve `(familyId, isoDate, dayType)` → the templateId we should apply, or
 * null if no template fits.
 */
export async function resolveTemplateIdForDate(
  familyId: string,
  isoDate: string,
  dayType: DayType,
): Promise<string | null> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("day_templates")
    .select("id, family_id, name, description, default_weekdays, day_type, is_active")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .eq("is_active", true)
    .eq("day_type", dayType);
  const rows = (data ?? []) as Array<{
    id: string;
    family_id: string;
    name: string;
    description: string | null;
    default_weekdays: string | null;
    day_type: string;
    is_active: boolean;
  }>;
  const templates: DayTemplate[] = rows.map((r) => ({
    id: r.id,
    familyId: r.family_id,
    name: r.name,
    description: r.description ?? null,
    defaultWeekdays: r.default_weekdays ?? "",
    dayType: r.day_type as DayType,
    isActive: r.is_active,
    blocks: [],
  }));
  const wd = weekdayKeyForIsoDate(isoDate);
  return pickTemplateForWeekdayAndType(templates, wd, dayType)?.id ?? null;
}

/**
 * Pick a system actor user_id for service-role writes that audit trails want
 * a uuid for. We use the first non-deleted admin of the family. Returns null
 * if the family has none — callers MUST handle that (the cron skips).
 */
export async function getFirstFamilyAdminUserId(
  familyId: string,
): Promise<string | null> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("user_roles")
    .select("user_id")
    .eq("family_id", familyId)
    .eq("role", "admin")
    .eq("is_deleted", false)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  return (data?.user_id as string) ?? null;
}
