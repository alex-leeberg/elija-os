/**
 * Family-wide settings (Drive folders, calendar mode, branding).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });

const SaveSchema = AccessTokenSchema.extend({
  driveInboxFolderId: z.string().trim().max(120).nullable().optional(),
  driveProcessedFolderId: z.string().trim().max(120).nullable().optional(),
});

const CalendarModeSchema = AccessTokenSchema.extend({
  calendarMode: z.enum(["home_base", "external_focus"]),
});

const BrandLogoSchema = AccessTokenSchema.extend({
  brandLogoUrl: z.string().url().max(500).nullable(),
});


const ProactiveHorizonSchema = AccessTokenSchema.extend({
  enabled: z.boolean(),
});

const NightlyHrWatchdogSchema = AccessTokenSchema.extend({
  enabled: z.boolean(),
});

const KidViewRoutineDisplaySchema = AccessTokenSchema.extend({
  mode: z.enum(["unpack", "card"]),
});

const NightModeSchema = AccessTokenSchema.extend({
  enabled: z.boolean(),
  enabledType: z.enum(["amber-lava", "sand-pendulum"]),
  wakeUpTime: z.string().regex(/^\d{2}:\d{2}$/),
});

const BackfillThresholdSchema = AccessTokenSchema.extend({
  months: z.number().int().min(0).max(240),
});

const AutomationSchema = AccessTokenSchema.extend({
  regionCode: z.string().regex(/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/).optional(),
  aiAutofillEnabled: z.boolean().optional(),
  autoHolidayDayType: z
    .enum(["holiday_home", "holiday_trip", "holiday_transit"])
    .optional(),
});

type FamilySettings = {
  driveInboxFolderId: string | null;
  driveProcessedFolderId: string | null;
  calendarMode: "home_base" | "external_focus";
  brandLogoUrl: string | null;
  
  proactiveHorizonEnabled: boolean;
  nightlyHrWatchdogEnabled: boolean;
  kidViewRoutineDisplay: "unpack" | "card";
  backfillThresholdMonths: number;
  regionCode: string;
  aiAutofillEnabled: boolean;
  autoHolidayDayType: "holiday_home" | "holiday_trip" | "holiday_transit";
  /** Does the day ask a short question when an activity is ticked off? */
  autoLog: {
    enabled: boolean;
    voiceDefault: boolean;
    idleCloseSeconds: number;
  };
  nightMode: {
    enabled: boolean;
    enabledType: "amber-lava" | "sand-pendulum";
    wakeUpTime: string;
  };
};


async function fetchSettings(familyId: string): Promise<FamilySettings> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("family_settings")
    .select("drive_inbox_folder_id, drive_processed_folder_id, calendar_mode, brand_logo_url, proactive_prep_enabled, nightly_hr_watchdog_enabled, kid_view_routine_display, backfill_threshold_months, night_mode_enabled, night_mode_type, wake_up_time, autolog_enabled, autolog_voice_default, autolog_idle_close_seconds, region_code, ai_autofill_enabled, auto_holiday_day_type")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  return {
    driveInboxFolderId: data?.drive_inbox_folder_id ?? null,
    driveProcessedFolderId: data?.drive_processed_folder_id ?? null,
    calendarMode: (data?.calendar_mode as "home_base" | "external_focus") ?? "home_base",
    brandLogoUrl: data?.brand_logo_url ?? null,
    proactiveHorizonEnabled: data?.proactive_prep_enabled ?? true,
    nightlyHrWatchdogEnabled: Boolean(data?.nightly_hr_watchdog_enabled),
    autoLog: {
      enabled: data?.autolog_enabled ?? true,
      voiceDefault: data?.autolog_voice_default ?? false,
      idleCloseSeconds: Number(data?.autolog_idle_close_seconds ?? 18) || 18,
    },
    kidViewRoutineDisplay:
      (data?.kid_view_routine_display as "unpack" | "card") ?? "unpack",
    backfillThresholdMonths:
      typeof data?.backfill_threshold_months === "number"
        ? data.backfill_threshold_months
        : 6,
    regionCode: (data?.region_code as string) || "DE-BY",
    aiAutofillEnabled: Boolean(data?.ai_autofill_enabled),
    autoHolidayDayType:
      (data?.auto_holiday_day_type as
        | "holiday_home"
        | "holiday_trip"
        | "holiday_transit") ?? "holiday_home",
    nightMode: {
      enabled: Boolean(data?.night_mode_enabled),
      enabledType:
        (data?.night_mode_type as "amber-lava" | "sand-pendulum") ?? "amber-lava",
      wakeUpTime: (data?.wake_up_time as string) ?? "06:30",
    },
  };
}

export const saveFamilyBackfillThreshold = createServerFn({ method: "POST" })
  .inputValidator((data) => BackfillThresholdSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");
    const client = supabaseAdmin as any;
    await client.from("family_settings").upsert(
      {
        family_id: admin.familyId,
        backfill_threshold_months: data.months,
        updated_by: admin.userId,
        created_by: admin.userId,
        is_deleted: false,
      },
      { onConflict: "family_id" },
    );
    return fetchSettings(admin.familyId);
  });

export const getFamilySettings = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return fetchSettings(admin.familyId);
  });


export const saveFamilyDriveSettings = createServerFn({ method: "POST" })
  .inputValidator((data) => SaveSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");

    const client = supabaseAdmin as any;
    const inbox = data.driveInboxFolderId?.trim() || null;
    const processed = data.driveProcessedFolderId?.trim() || null;

    await client.from("family_settings").upsert(
      {
        family_id: admin.familyId,
        drive_inbox_folder_id: inbox,
        drive_processed_folder_id: processed,
        updated_by: admin.userId,
        created_by: admin.userId,
        is_deleted: false,
      },
      { onConflict: "family_id" },
    );

    return fetchSettings(admin.familyId);
  });

export const saveFamilyCalendarMode = createServerFn({ method: "POST" })
  .inputValidator((data) => CalendarModeSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");
    const client = supabaseAdmin as any;
    await client.from("family_settings").upsert(
      {
        family_id: admin.familyId,
        calendar_mode: data.calendarMode,
        updated_by: admin.userId,
        created_by: admin.userId,
        is_deleted: false,
      },
      { onConflict: "family_id" },
    );
    return fetchSettings(admin.familyId);
  });

export const saveFamilyBrandLogo = createServerFn({ method: "POST" })
  .inputValidator((data) => BrandLogoSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");
    const client = supabaseAdmin as any;
    await client.from("family_settings").upsert(
      {
        family_id: admin.familyId,
        brand_logo_url: data.brandLogoUrl,
        updated_by: admin.userId,
        created_by: admin.userId,
        is_deleted: false,
      },
      { onConflict: "family_id" },
    );
    return fetchSettings(admin.familyId);
  });


export const saveProactiveHorizonEnabled = createServerFn({ method: "POST" })
  .inputValidator((data) => ProactiveHorizonSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");
    const client = supabaseAdmin as any;
    await client.from("family_settings").upsert(
      {
        family_id: admin.familyId,
        proactive_prep_enabled: data.enabled,
        updated_by: admin.userId,
        created_by: admin.userId,
        is_deleted: false,
      },
      { onConflict: "family_id" },
    );
    return fetchSettings(admin.familyId);
  });

export const saveNightlyHrWatchdogEnabled = createServerFn({ method: "POST" })
  .inputValidator((data) => NightlyHrWatchdogSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");
    const client = supabaseAdmin as any;
    await client.from("family_settings").upsert(
      {
        family_id: admin.familyId,
        nightly_hr_watchdog_enabled: data.enabled,
        updated_by: admin.userId,
        created_by: admin.userId,
        is_deleted: false,
      },
      { onConflict: "family_id" },
    );
    return fetchSettings(admin.familyId);
  });

export const saveKidViewRoutineDisplay = createServerFn({ method: "POST" })
  .inputValidator((data) => KidViewRoutineDisplaySchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");
    const client = supabaseAdmin as any;
    await client.from("family_settings").upsert(
      {
        family_id: admin.familyId,
        kid_view_routine_display: data.mode,
        updated_by: admin.userId,
        created_by: admin.userId,
        is_deleted: false,
      },
      { onConflict: "family_id" },
    );
    return fetchSettings(admin.familyId);
  });

export const saveNightModeSettings = createServerFn({ method: "POST" })
  .inputValidator((data) => NightModeSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");
    const client = supabaseAdmin as any;
    await client.from("family_settings").upsert(
      {
        family_id: admin.familyId,
        night_mode_enabled: data.enabled,
        night_mode_type: data.enabledType,
        wake_up_time: data.wakeUpTime,
        updated_by: admin.userId,
        created_by: admin.userId,
        is_deleted: false,
      },
      { onConflict: "family_id" },
    );
    return fetchSettings(admin.familyId);
  });




export const getPublicFamilyBranding = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ familyId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const client = supabaseAdmin as any;
    const { data: row } = await client
      .from("family_settings")
      .select("brand_logo_url")
      .eq("family_id", data.familyId)
      .eq("is_deleted", false)
      .maybeSingle();
    return { brandLogoUrl: (row?.brand_logo_url as string | null) ?? null };
  });

/**
 * Save automation settings for the deterministic planning engine.
 * - `regionCode`: which holiday calendar this family follows (e.g. DE-BY).
 * - `aiAutofillEnabled`: the strict "TikTok-Mode" kill switch. Default OFF.
 * - `autoHolidayDayType`: tag the holiday cron auto-applies (home/trip/transit).
 */
export const saveFamilyAutomationSettings = createServerFn({ method: "POST" })
  .inputValidator((data) => AutomationSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");
    const client = supabaseAdmin as any;
    const patch: Record<string, unknown> = {
      family_id: admin.familyId,
      updated_by: admin.userId,
      created_by: admin.userId,
      is_deleted: false,
    };
    if (data.regionCode !== undefined) patch.region_code = data.regionCode;
    if (data.aiAutofillEnabled !== undefined)
      patch.ai_autofill_enabled = data.aiAutofillEnabled;
    if (data.autoHolidayDayType !== undefined)
      patch.auto_holiday_day_type = data.autoHolidayDayType;
    await client
      .from("family_settings")
      .upsert(patch, { onConflict: "family_id" });
    return fetchSettings(admin.familyId);
  });

const AutoLogSchema = z.object({
  accessToken: z.string().min(1),
  enabled: z.boolean(),
  voiceDefault: z.boolean(),
});

/** "Does the day ask along?" — one family switch, plus the voice default. */
export const saveAutoLogSettings = createServerFn({ method: "POST" })
  .inputValidator((data) => AutoLogSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");
    const client = supabaseAdmin as any;
    await client.from("family_settings").upsert(
      {
        family_id: admin.familyId,
        autolog_enabled: data.enabled,
        autolog_voice_default: data.voiceDefault,
        updated_by: admin.userId,
        created_by: admin.userId,
        is_deleted: false,
      },
      { onConflict: "family_id" },
    );
    return fetchSettings(admin.familyId);
  });
