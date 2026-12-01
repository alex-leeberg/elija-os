/**
 * dayRollover.server.ts — state behind the "Tageswechsel" box in the live view.
 *
 * Two jobs:
 *   1. Report what tomorrow already holds (template name + item count), so the
 *      parent can see that the two-day look-ahead really did its work.
 *   2. Store / clear the display-only look-ahead (`family_settings
 *      .live_day_override_date`). This NEVER re-dates a stored day: the live
 *      view simply renders tomorrow's `plan_date` early, and the override
 *      expires by itself once `elijaDayKey()` catches up.
 *
 * Demo tenants (Master + public Sandbox) are excluded server-side — their live
 * day is a curated fixture that must stay put.
 */

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { elijaDayKey } from "@/lib/time/berlinNow";
import {
  DEMO_MASTER_FAMILY_ID,
  DEMO_SANDBOX_FAMILY_ID,
} from "@/lib/demo/sandboxPolicy";
import { addDaysToDayKey } from "@elija-os/core/planner/dayRollover";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import {
  resolveDayTypeForDate,
  resolveTemplateIdForDate,
} from "./planner/dayResolver.server";

export type DayRolloverState = {
  /** Berlin/03:00 day key as the SERVER sees it (sanity anchor for the client). */
  todayKey: string;
  tomorrowKey: string;
  /** Display-only look-ahead date, or null. Always null for demo tenants. */
  overrideDate: string | null;
  isDemo: boolean;
  tomorrow: {
    itemCount: number;
    templateName: string | null;
    dayType: string | null;
    isCleared: boolean;
  };
};

function isDemoFamily(familyId: string): boolean {
  return familyId === DEMO_MASTER_FAMILY_ID || familyId === DEMO_SANDBOX_FAMILY_ID;
}

export async function getDayRolloverState(accessToken: string): Promise<DayRolloverState> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const todayKey = elijaDayKey();
  const tomorrowKey = addDaysToDayKey(todayKey, 1);
  const isDemo = isDemoFamily(admin.familyId);

  // NEVER swallow these errors: a failed read used to look exactly like an
  // empty tomorrow ("Morgen ist noch leer") — a wrong column name once did.
  const [settingsRes, dayRes] = await Promise.all([
    client
      .from("family_settings")
      .select("live_day_override_date")
      .eq("family_id", admin.familyId)
      .maybeSingle(),
    client
      .from("planned_days")
      .select("id, cleared_at, template_id, day_type")
      .eq("family_id", admin.familyId)
      .eq("plan_date", tomorrowKey)
      .eq("is_deleted", false)
      .maybeSingle(),
  ]);
  if (settingsRes.error) throw new Error(settingsRes.error.message);
  if (dayRes.error) throw new Error(dayRes.error.message);
  const settings = settingsRes.data;
  const day = dayRes.data;

  let itemCount = 0;
  if (day?.id) {
    const { count, error: countError } = await client
      .from("planned_day_items")
      .select("id", { count: "exact", head: true })
      .eq("planned_day_id", day.id)
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false);
    if (countError) throw new Error(countError.message);
    itemCount = count ?? 0;
  }

  // Name of the template that shapes tomorrow: the one actually applied, or
  // the one the resolver WOULD pick — parents care about the label either way.
  let templateName: string | null = null;
  let dayType: string | null = (day?.day_type as string | null) ?? null;
  let templateId: string | null = (day?.template_id as string | null) ?? null;
  if (!templateId) {
    const resolved = await resolveDayTypeForDate(admin.familyId, tomorrowKey);
    dayType = dayType ?? resolved.dayType;
    templateId = await resolveTemplateIdForDate(
      admin.familyId,
      tomorrowKey,
      resolved.dayType,
    );
  }
  if (templateId) {
    const { data: tpl } = await client
      .from("day_templates")
      .select("name")
      .eq("id", templateId)
      .maybeSingle();
    templateName = (tpl?.name as string | null) ?? null;
  }

  const rawOverride = (settings?.live_day_override_date as string | null) ?? null;

  return {
    todayKey,
    tomorrowKey,
    isDemo,
    // Expired or demo overrides never leave the server.
    overrideDate: isDemo || !rawOverride || rawOverride <= todayKey ? null : rawOverride,
    tomorrow: {
      itemCount,
      templateName,
      dayType,
      isCleared: Boolean(day?.cleared_at),
    },
  };
}

/**
 * Which plan_date is "the live day" for this family RIGHT NOW?
 *
 * Both the parent live view and the child device read their queue through the
 * same snapshots, so the look-ahead has to be resolved here — otherwise the
 * parent pulls tomorrow forward and the child screen stays on today.
 */
export async function resolveFamilyLiveDayKey(familyId: string): Promise<string> {
  return (await resolveFamilyLiveDay(familyId)).dayKey;
}

/**
 * The live day plus, when pulled forward, the moment it was pulled. That moment
 * is the day's real start: sentences and log entries before the regular
 * rollover hour belong to the new day (see `elijaDayStartMs`).
 */
export async function resolveFamilyLiveDay(
  familyId: string,
): Promise<{ dayKey: string; pulledForwardAt: string | null }> {
  const todayKey = elijaDayKey();
  if (isDemoFamily(familyId)) return { dayKey: todayKey, pulledForwardAt: null };
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("family_settings")
    .select("live_day_override_date, live_day_override_set_at")
    .eq("family_id", familyId)
    .maybeSingle();
  const override = (data?.live_day_override_date as string | null) ?? null;
  if (override && override > todayKey) {
    return { dayKey: override, pulledForwardAt: (data?.live_day_override_set_at as string | null) ?? null };
  }
  // The look-ahead expires by itself, but the stored row would keep an old date
  // forever. Clear it here (PATCH: only the two override columns are written) so
  // no future reader can mistake it for an active skip.
  if (override) {
    await client
      .from("family_settings")
      .update({ live_day_override_date: null, live_day_override_set_at: null })
      .eq("family_id", familyId)
      .not("live_day_override_date", "is", null);
  }
  return { dayKey: todayKey, pulledForwardAt: null };
}

export async function setLiveDayOverride(
  accessToken: string,
  overrideDate: string | null,
): Promise<{ ok: true; overrideDate: string | null }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (isDemoFamily(admin.familyId)) {
    // The demo's live day is curated; a look-ahead would break the fixture.
    return { ok: true, overrideDate: null };
  }
  const todayKey = elijaDayKey();
  const next = overrideDate && overrideDate > todayKey ? overrideDate : null;

  const client = supabaseAdmin as any;
  // PATCH semantics: only the two override columns are ever written.
  const { error } = await client
    .from("family_settings")
    .update({
      live_day_override_date: next,
      live_day_override_set_at: next ? new Date().toISOString() : null,
    })
    .eq("family_id", admin.familyId);
  if (error) throw new Error(error.message);

  return { ok: true, overrideDate: next };
}
