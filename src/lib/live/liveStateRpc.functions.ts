/**
 * liveStateRpc — client-safe serverFn wrappers used by
 * `<LiveStateProvider>`'s lazy worker.
 *
 * These wrappers exist in `src/lib/` (NOT `src/server/`) so they are
 * outside the TanStack import-protection deny list for `src/server/`.
 * Their `.handler()` bodies run server-only — the TanStack splitter
 * extracts the handler closure into a server-only module and replaces
 * the client import with an RPC stub — so the `await import("@/server/...")`
 * calls inside the handler never reach the browser bundle.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });
const SymbolsStateSchema = AccessTokenSchema.extend({
  selectedSetId: z.string().uuid().nullable().optional(),
});

export const getAdminPlannerSyncStateRpc = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { getAdminPlannerCloudState } = await import(
      "@/server/plannerSync.server"
    );
    return getAdminPlannerCloudState(data.accessToken);
  });

export const getAdminSymbolsRpc = createServerFn({ method: "POST" })
  .inputValidator((data) => SymbolsStateSchema.parse(data))
  .handler(async ({ data }) => {
    const { getAdminSymbolsState } = await import("@/server/adminSymbols.server");
    return getAdminSymbolsState(data.accessToken, data.selectedSetId);
  });

/**
 * Phase 5 — Kid View family settings (night-mode + routine-display mode).
 *
 * Replaces the legacy IDB snapshot read in `<KidPlannerCanvas>`. The kid
 * view now sources every render input from the shared <LiveStateProvider>
 * so admin and kid faces stay in lock-step with zero offline drift.
 *
 * Returns plain DTOs only; safe to ship to the client.
 */
export const getKidViewSettingsRpc = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { getVerifiedAdminFamily } = await import("@/server/plannerSync.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { parseUpcomingCount } = await import("@elija-os/core/kid/kidViewDisplay");
    const { DEFAULT_KID_EXIT_HOLD, parseHoldSeconds } = await import(
      "@elija-os/core/kid/kioskExitLock"
    );
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { data: row } = await (supabaseAdmin as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          eq: (c: string, v: string) => { maybeSingle: () => Promise<{ data: Record<string, unknown> | null }> };
        };
      };
    })
      .from("family_settings")
      .select(
        "kid_view_routine_display, night_mode_enabled, night_mode_type, wake_up_time, kid_view_timers_disabled, kid_view_upcoming_count, kid_exit_hold_seconds_phone, kid_exit_hold_seconds_tablet, kid_view_veto_enabled, kid_view_theme_switcher, kid_locale, kid_parent_button_enabled, kid_parent_button_text, kid_parent_button_icon, talk_theme_set_id, parent_talk_bear_requires_tap, parent_talk_audio_requires_tap, kid_bear_presence",
      )
      .eq("family_id", admin.familyId)
      .maybeSingle();

    const settings = (row ?? {}) as {
      kid_view_routine_display?: "unpack" | "card";
      night_mode_enabled?: boolean;
      night_mode_type?: "amber-lava" | "sand-pendulum";
      wake_up_time?: string;
      kid_view_timers_disabled?: boolean;
      kid_view_upcoming_count?: number | null;
      kid_exit_hold_seconds_phone?: number | null;
      kid_exit_hold_seconds_tablet?: number | null;
      kid_view_veto_enabled?: boolean;
      kid_view_theme_switcher?: boolean | null;
      kid_locale?: string | null;
      kid_parent_button_enabled?: boolean | null;
      kid_parent_button_text?: string | null;
      kid_parent_button_icon?: string | null;
      talk_theme_set_id?: string | null;
      parent_talk_bear_requires_tap?: boolean | null;
      parent_talk_audio_requires_tap?: boolean | null;
      kid_bear_presence?: string | null;
    };
    return {
      talkThemeSetId: settings.talk_theme_set_id ?? null,
      bearPresence: (settings.kid_bear_presence === "off" || settings.kid_bear_presence === "animated" ? settings.kid_bear_presence : "picture") as "off" | "picture" | "animated",
      kidViewRoutineDisplay: settings.kid_view_routine_display === "card" ? "card" : "unpack",
      timersDisabled: Boolean(settings.kid_view_timers_disabled),
      vetoEnabled: Boolean(settings.kid_view_veto_enabled),
      // Default ON: switching the picture style is harmless and delightful.
      themeSwitcherEnabled: settings.kid_view_theme_switcher !== false,
      kidLocale: settings.kid_locale === "de" || settings.kid_locale === "en" ? settings.kid_locale : null,
      upcomingCount: parseUpcomingCount(settings.kid_view_upcoming_count ?? null),
      exitHold: {
        phone: parseHoldSeconds(
          settings.kid_exit_hold_seconds_phone ?? undefined,
          DEFAULT_KID_EXIT_HOLD.phone,
        ),
        tablet: parseHoldSeconds(
          settings.kid_exit_hold_seconds_tablet ?? undefined,
          DEFAULT_KID_EXIT_HOLD.tablet,
        ),
      },
      parentTalkTap: {
        bearRequiresTap: settings.parent_talk_bear_requires_tap === true,
        audioRequiresTap: settings.parent_talk_audio_requires_tap === true,
      },
      parentButton: {
        enabled: settings.kid_parent_button_enabled !== false,
        text: settings.kid_parent_button_text ?? null,
        icon: settings.kid_parent_button_icon ?? null,
      },
      nightModeSettings: {
        enabled: Boolean(settings.night_mode_enabled),
        enabledType: (settings.night_mode_type ?? "amber-lava") as "amber-lava" | "sand-pendulum",
        wakeUpTime: settings.wake_up_time ?? "06:30",
      },
    } as const;
  });

/** Persist the two Live-control-box Kid View toggles (timers + queue length). */
export const saveKidViewDisplaySettingsRpc = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      timersDisabled: z.boolean().optional(),
      upcomingCount: z.union([z.number().int().min(0).max(10), z.literal("all")]).optional(),
      exitHoldPhone: z.number().int().min(0).max(8).optional(),
      exitHoldTablet: z.number().int().min(0).max(8).optional(),
      vetoEnabled: z.boolean().optional(),
      themeSwitcherEnabled: z.boolean().optional(),
      kidLocale: z.enum(["de", "en"]).nullable().optional(),
      parentButtonEnabled: z.boolean().optional(),
      parentButtonText: z.string().max(200).nullable().optional(),
      parentButtonIcon: z.string().max(64).nullable().optional(),
      parentTalkBearRequiresTap: z.boolean().optional(),
      parentTalkAudioRequiresTap: z.boolean().optional(),
      bearPresence: z.enum(["off", "picture", "animated"]).optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { getVerifiedAdminFamily } = await import("@/server/plannerSync.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { serializeUpcomingCount } = await import("@elija-os/core/kid/kidViewDisplay");
    const { serializeHoldSeconds } = await import("@elija-os/core/kid/kioskExitLock");
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const patch: Record<string, unknown> = {
      family_id: admin.familyId,
      updated_by: admin.userId,
      created_by: admin.userId,
      is_deleted: false,
    };
    if (data.timersDisabled !== undefined) patch.kid_view_timers_disabled = data.timersDisabled;
    if (data.upcomingCount !== undefined) {
      patch.kid_view_upcoming_count = serializeUpcomingCount(data.upcomingCount);
    }
    if (data.vetoEnabled !== undefined) patch.kid_view_veto_enabled = data.vetoEnabled;
    if (data.themeSwitcherEnabled !== undefined) {
      patch.kid_view_theme_switcher = data.themeSwitcherEnabled;
    }
    if (data.kidLocale !== undefined) patch.kid_locale = data.kidLocale;
    if (data.exitHoldPhone !== undefined) {
      patch.kid_exit_hold_seconds_phone = serializeHoldSeconds(data.exitHoldPhone);
    }
    if (data.exitHoldTablet !== undefined) {
      patch.kid_exit_hold_seconds_tablet = serializeHoldSeconds(data.exitHoldTablet);
    }
    if (data.parentTalkBearRequiresTap !== undefined) {
      patch.parent_talk_bear_requires_tap = data.parentTalkBearRequiresTap;
    }
    if (data.parentTalkAudioRequiresTap !== undefined) {
      patch.parent_talk_audio_requires_tap = data.parentTalkAudioRequiresTap;
    }
    if (data.bearPresence !== undefined) patch.kid_bear_presence = data.bearPresence;
    if (data.parentButtonEnabled !== undefined) {
      patch.kid_parent_button_enabled = data.parentButtonEnabled;
    }
    if (data.parentButtonText !== undefined) {
      const { normalizeParentButtonText } = await import("@elija-os/core/talk/parentButton");
      patch.kid_parent_button_text = normalizeParentButtonText(data.parentButtonText);
    }
    if (data.parentButtonIcon !== undefined) {
      const { normalizeParentButtonIcon } = await import("@elija-os/core/talk/parentButton");
      patch.kid_parent_button_icon = normalizeParentButtonIcon(data.parentButtonIcon);
    }

    const { error } = await (supabaseAdmin as unknown as {
      from: (t: string) => {
        upsert: (
          values: Record<string, unknown>,
          options: { onConflict: string },
        ) => Promise<{ error: { message: string } | null }>;
      };
    })
      .from("family_settings")
      .upsert(patch, { onConflict: "family_id" });
    if (error) throw new Error(error.message);
    return { ok: true } as const;
  });

/**
 * Kid View theme switcher — the child's own picture-style choice.
 * Read: themes that can paint today's plan. Write: activate one of them.
 */
export const listKidThemeOptionsRpc = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      activeConceptKey: z.string().min(1).max(200).nullish(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { listKidThemeOptions } = await import("@/server/kidThemes.server");
    return listKidThemeOptions(data.accessToken, data.activeConceptKey ?? null);
  });


export const activateKidThemeRpc = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({ setId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data }) => {
    const { activateKidTheme } = await import("@/server/kidThemes.server");
    return activateKidTheme(data.accessToken, data.setId);
  });
