/**
 * Content translations for the signed-in family (+ shared canon rows).
 * Reads go through RLS; writes only for family managers.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sourceHash } from "@elija-os/core/i18n/localizedContent";
import { isFounderEmail } from "@elija-os/core/auth/roleTiers";

export const listContentTranslationsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ locale: z.string().min(2).max(8) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("content_translations")
      .select("entity_type, entity_id, field, locale, text, source_hash, status, family_id")
      .eq("locale", data.locale)
      .limit(5000);
    if (error) {
      console.error("[contentTranslations] list failed", error.message);
      return { rows: [] };
    }
    return { rows: rows ?? [] };
  });

const ItemSchema = z.object({
  entityType: z.enum(["activity_concept", "saved_routine", "saved_routine_item", "talk_phrase", "bear_announcement", "day_template"]),
  entityId: z.string().min(1).max(200),
  field: z.string().min(1).max(40),
  text: z.string().max(2000),
  sourceLocale: z.string().max(8).optional(),
});

/** Background translation after a save. Never fails the caller. */
export const translateContentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ familyId: z.string().uuid(), items: z.array(ItemSchema).max(40), locale: z.string().default("en") }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("can_manage_family", { _family_id: data.familyId });
    if (!ok) return { written: 0, skipped: data.items.length };
    const { translateAndStore } = await import("@/server/contentTranslate.server");
    return translateAndStore(context.supabase, data.familyId, data.items, data.locale);
  });

/** Parent correction from the edit drawer → status manual, never auto-overwritten. */
export const saveManualTranslationFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ familyId: z.string().uuid(), item: ItemSchema, locale: z.string().min(2).max(8), translation: z.string().min(1).max(2000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("content_translations").upsert(
      {
        family_id: data.familyId,
        entity_type: data.item.entityType,
        entity_id: data.item.entityId,
        field: data.item.field,
        locale: data.locale,
        text: data.translation.trim(),
        source_hash: sourceHash(data.item.text),
        status: "manual",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "family_id,entity_type,entity_id,field,locale" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Quiet background sweep for the signed-in manager's family. */
export const sweepContentTranslationsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ familyId: z.string().uuid(), locale: z.string().default("en") }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("can_manage_family", { _family_id: data.familyId });
    if (!ok) return { written: 0, pending: 0 };
    const { sweepFamilyTranslations } = await import("@/server/contentTranslate.server");
    return sweepFamilyTranslations(context.supabase, data.familyId, data.locale);
  });

/** Founder-only: translation coverage per family (counts, no texts). */
export const translationStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = (context.claims as { email?: string } | undefined)?.email ?? null;
    if (!isFounderEmail(email)) throw new Error("forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { translationStatusOverview } = await import("@/server/contentTranslate.server");
    return { families: await translationStatusOverview(supabaseAdmin, "en") };
  });

/** Editor context: is the activity shared, does the family use English, is its AI asleep? */
export const translationContextFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ familyId: z.string().uuid(), conceptKey: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("can_manage_family", { _family_id: data.familyId });
    if (!ok) return { canon: false, languageUsed: false, aiPaused: false, aiPausedUntil: null as string | null };
    const { canonicalKeys, familyLocales } = await import("@/server/contentTranslate.server");
    const [canon, locales, settings] = await Promise.all([
      canonicalKeys([data.conceptKey]),
      familyLocales(data.familyId),
      context.supabase.from("family_settings").select("ai_paused_until").eq("family_id", data.familyId).maybeSingle(),
    ]);
    const aiPausedUntil = ((settings.data as { ai_paused_until?: string | null } | null)?.ai_paused_until ?? null) as string | null;
    const aiPaused = !!aiPausedUntil && new Date(aiPausedUntil).getTime() > Date.now();
    return { canon: canon.has(data.conceptKey), languageUsed: locales.includes("en"), aiPaused, aiPausedUntil };
  });
