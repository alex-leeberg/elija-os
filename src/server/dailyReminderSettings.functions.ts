/**
 * Step 7 — Daily reminder settings (global toggle + per-admin time pickers).
 *
 * Global: family_settings.daily_reminders_enabled  (admin-only write).
 * Per-admin: caregiver_profiles.reminder_prefs JSONB
 *   { level1_web_time, level2_sms_time, opt_out_level1, opt_out_level2, opt_out_level3 }
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const Access = z.object({ accessToken: z.string().min(1) });
const TimeStr = z.string().regex(/^\d{2}:\d{2}$/);

const PrefsSchema = z.object({
  level1_web_time: TimeStr.default("21:00"),
  level2_sms_time: TimeStr.default("10:00"),
  opt_out_level1: z.boolean().default(false),
  opt_out_level2: z.boolean().default(false),
  opt_out_level3: z.boolean().default(false),
});
export type ReminderPrefs = z.infer<typeof PrefsSchema>;

const DEFAULTS: ReminderPrefs = {
  level1_web_time: "21:00",
  level2_sms_time: "10:00",
  opt_out_level1: false,
  opt_out_level2: false,
  opt_out_level3: false,
};

function mergePrefs(raw: unknown): ReminderPrefs {
  const parsed = PrefsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : DEFAULTS;
}

/* -------------------- Global toggle -------------------- */

export const getDailyReminderSettingsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const client = supabaseAdmin as any;

    const { data: family } = await client
      .from("family_settings")
      .select("daily_reminders_enabled")
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .maybeSingle();

    const { data: caregivers } = await client
      .from("caregiver_profiles")
      .select("id, display_name, role, user_id, reminder_prefs")
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .order("escalation_priority", { ascending: true });

    return {
      ok: true as const,
      familyId: admin.familyId,
      familyEnabled: family?.daily_reminders_enabled !== false,
      viewerUserId: admin.userId,
      caregivers: ((caregivers ?? []) as any[]).map((c) => ({
        id: c.id as string,
        userId: (c.user_id as string | null) ?? null,
        displayName: c.display_name as string,
        role: c.role as string,
        prefs: mergePrefs(c.reminder_prefs),
      })),
    };
  });

const SetGlobalSchema = Access.extend({ enabled: z.boolean() });

export const setDailyRemindersEnabledFn = createServerFn({ method: "POST" })
  .inputValidator((d) => SetGlobalSchema.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");
    const client = supabaseAdmin as any;
    const { error } = await client
      .from("family_settings")
      .upsert(
        {
          family_id: admin.familyId,
          daily_reminders_enabled: data.enabled,
          updated_by: admin.userId,
          created_by: admin.userId,
          is_deleted: false,
        },
        { onConflict: "family_id" },
      );
    if (error) throw new Error("family-settings-upsert-failed");
    return { ok: true as const, enabled: data.enabled };
  });

/* -------------------- Per-admin prefs -------------------- */

const SetPrefsSchema = Access.extend({
  caregiverId: z.string().uuid(),
  prefs: PrefsSchema.partial(),
});

export const setCaregiverReminderPrefsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => SetPrefsSchema.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const client = supabaseAdmin as any;

    // Read current row to ensure family scope and to merge prefs.
    const { data: row } = await client
      .from("caregiver_profiles")
      .select("id, family_id, user_id, reminder_prefs")
      .eq("id", data.caregiverId)
      .eq("is_deleted", false)
      .maybeSingle();
    if (!row || row.family_id !== admin.familyId) throw new Error("caregiver-not-found");

    // Caregivers may only edit their OWN row; admins may edit any.
    if (admin.role !== "admin" && row.user_id !== admin.userId) {
      throw new Error("forbidden");
    }

    const merged = { ...mergePrefs(row.reminder_prefs), ...data.prefs };
    const { error } = await client
      .from("caregiver_profiles")
      .update({ reminder_prefs: merged, updated_by: admin.userId })
      .eq("id", data.caregiverId);
    if (error) throw new Error("caregiver-update-failed");

    return { ok: true as const, prefs: mergePrefs(merged) };
  });
