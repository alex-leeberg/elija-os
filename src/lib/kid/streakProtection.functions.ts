import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Token = z.object({ accessToken: z.string().min(1) });
async function ctx(accessToken: string) {
  const { getVerifiedAdminFamily } = await import("@/server/plannerSync.server");
  const admin = await getVerifiedAdminFamily(accessToken);
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  return { admin, db };
}

export const getStreakProtectionFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.parse(d))
  .handler(async ({ data }) => {
    const { admin, db } = await ctx(data.accessToken);
    const { data: row, error } = await db.from("family_settings")
      .select("kid_streak_enabled,kid_streak_state").eq("family_id", admin.familyId).single();
    if (error) throw new Error(error.message);
    return { enabled: row.kid_streak_enabled, state: row.kid_streak_state };
  });

export const completeKidWithProtectionFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.extend({ itemId: z.string().uuid(), key: z.string().min(8).max(120) }).parse(d))
  .handler(async ({ data }) => {
    const { admin, db } = await ctx(data.accessToken);
    const { data: result, error } = await db.rpc("kid_streak_complete", {
      p_family_id: admin.familyId, p_actor_user_id: admin.userId, p_item_id: data.itemId, p_key: data.key,
    });
    if (error) throw new Error(error.message);
    return result;
  });

export const resolveStreakProtectionFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.extend({ incidentId: z.string(), undo: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { admin, db } = await ctx(data.accessToken);
    const { data: state, error } = await db.rpc("kid_streak_resolve", {
      p_family_id: admin.familyId, p_actor_user_id: admin.userId, p_incident_id: data.incidentId, p_undo: data.undo,
    });
    if (error) throw new Error(error.message);
    return state;
  });

export const setStreakProtectionFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.extend({ enabled: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { admin, db } = await ctx(data.accessToken);
    const { error } = await db.from("family_settings").update({
      kid_streak_enabled: data.enabled,
      ...(data.enabled ? {} : { kid_streak_state: {} }),
    }).eq("family_id", admin.familyId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });