import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

const Schema = z.object({
  accessToken: z.string().min(1),
  locale: z.enum(["en", "de"]),
});

export const updateMyLocale = createServerFn({ method: "POST" })
  .inputValidator((data) => Schema.parse(data))
  .handler(async ({ data }) => {
    const { data: userData, error: authError } = await supabaseAdmin.auth.getUser(data.accessToken);
    if (authError || !userData?.user) throw new Error("unauthorized");
    const userId = userData.user.id;

    const { error } = await (supabaseAdmin as any)
      .from("profiles")
      .update({ locale: data.locale })
      .eq("id", userId);

    if (error) throw new Error(error.message || "locale-update-failed");
    return { ok: true, locale: data.locale };
  });

const GetSchema = z.object({ accessToken: z.string().min(1) });

export const getMyLocale = createServerFn({ method: "POST" })
  .inputValidator((data) => GetSchema.parse(data))
  .handler(async ({ data }) => {
    const { data: userData, error: authError } = await supabaseAdmin.auth.getUser(data.accessToken);
    if (authError || !userData?.user) throw new Error("unauthorized");

    const { data: profile } = await (supabaseAdmin as any)
      .from("profiles")
      .select("locale")
      .eq("id", userData.user.id)
      .maybeSingle();

    // German-speaking launch market: a profile without a stored locale is NOT
    // an English user. `null` means "never chose", so the client keeps its own
    // resolved language instead of being force-flipped.
    const stored = profile?.locale as "en" | "de" | null | undefined;
    return { locale: stored ?? null };
  });

