/**
 * Kid night state — one row per family (`family_settings.kid_night_*`), so the
 * child device, a reload and the parent's Live view all see the same night.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Token = z.object({ accessToken: z.string().min(1) });

type NightRow = {
  kid_night_started_at: string | null;
  kid_night_released_at: string | null;
  kid_night_latest_wake: string | null;
  kid_night_paused_at: string | null;
  kid_night_quick_concepts: string[] | null;
};

async function ctx(accessToken: string) {
  const { getVerifiedAdminFamily } = await import("@/server/plannerSync.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = await getVerifiedAdminFamily(accessToken);
  // Columns are newer than the generated types.
  return { admin, db: supabaseAdmin as any };
}

export const getKidNightStateFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.parse(d))
  .handler(async ({ data }) => {
    const { admin, db } = await ctx(data.accessToken);
    const { data: row } = await db
      .from("family_settings")
      .select("kid_night_started_at, kid_night_released_at, kid_night_latest_wake, kid_night_paused_at, kid_night_quick_concepts")
      .eq("family_id", admin.familyId)
      .maybeSingle();
    const r = (row ?? {}) as Partial<NightRow>;
    return {
      startedAt: r.kid_night_started_at ?? null,
      releasedAt: r.kid_night_released_at ?? null,
      latestWake: r.kid_night_latest_wake ?? null,
      pausedAt: r.kid_night_paused_at ?? null,
      quickConcepts: r.kid_night_quick_concepts ?? [],
    };
  });

export const startKidNightFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.parse(d))
  .handler(async ({ data }) => {
    const { admin, db } = await ctx(data.accessToken);
    const startedAt = new Date().toISOString();
    await db
      .from("family_settings")
      .update({ kid_night_started_at: startedAt, kid_night_paused_at: null })
      .eq("family_id", admin.familyId);
    return { startedAt };
  });

export const releaseKidNightFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.parse(d))
  .handler(async ({ data }) => {
    const { admin, db } = await ctx(data.accessToken);
    const releasedAt = new Date().toISOString();
    await db
      .from("family_settings")
      .update({ kid_night_released_at: releasedAt, kid_night_released_by: admin.userId ?? null, kid_night_paused_at: null })
      .eq("family_id", admin.familyId);
    return { releasedAt };
  });

/** Pause (child awake) or resume (back to sleep) the running night; never touches the plan. */
export const setKidNightPausedFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.extend({ paused: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { admin, db } = await ctx(data.accessToken);
    const pausedAt = data.paused ? new Date().toISOString() : null;
    const { error } = await db
      .from("family_settings")
      .update({ kid_night_paused_at: pausedAt })
      .eq("family_id", admin.familyId);
    if (error) throw new Error(error.message);
    return { pausedAt };
  });
