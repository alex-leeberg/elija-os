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
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { data: row } = await (supabaseAdmin as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          eq: (c: string, v: string) => { maybeSingle: () => Promise<{ data: Record<string, unknown> | null }> };
        };
      };
    })
      .from("family_device_settings")
      .select("kid_view_routine_display, night_mode_enabled, night_mode_type, wake_up_time")
      .eq("family_id", admin.familyId)
      .maybeSingle();

    const settings = (row ?? {}) as {
      kid_view_routine_display?: "unpack" | "card";
      night_mode_enabled?: boolean;
      night_mode_type?: "amber-lava" | "sand-pendulum";
      wake_up_time?: string;
    };
    return {
      kidViewRoutineDisplay: settings.kid_view_routine_display === "card" ? "card" : "unpack",
      nightModeSettings: {
        enabled: Boolean(settings.night_mode_enabled),
        enabledType: (settings.night_mode_type ?? "amber-lava") as "amber-lava" | "sand-pendulum",
        wakeUpTime: settings.wake_up_time ?? "06:30",
      },
    } as const;
  });
