/**
 * Phase 8 — Server function for the admin dashboard to send a verification
 * SMS to a parent_phone_links row. Auth-protected: any family admin (per
 * user_roles) may trigger, not just families.created_by — the original
 * creator-only check silently failed for secondary admins.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendVerificationCode } from "@/server/parentPhoneVerify.server";

const Schema = z.object({ linkId: z.string().uuid() });

export const sendParentPhoneVerificationFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => Schema.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context as { userId: string };
    const admin = supabaseAdmin as any;

    const { data: link, error: linkErr } = await admin
      .from("parent_phone_links")
      .select("id, family_id")
      .eq("id", data.linkId)
      .eq("is_deleted", false)
      .maybeSingle();
    if (linkErr) {
      console.error("[parentPhoneVerify] phone-link lookup failed", linkErr);
      return { ok: false as const, error: "phone-link-not-found" };
    }
    if (!link) return { ok: false as const, error: "phone-link-not-found" };

    const { data: roleRow, error: roleErr } = await admin
      .from("user_roles")
      .select("user_id")
      .eq("user_id", userId)
      .eq("family_id", link.family_id)
      .eq("role", "admin")
      .eq("is_deleted", false)
      .maybeSingle();
    if (roleErr) {
      console.error("[parentPhoneVerify] role lookup failed", roleErr);
      return { ok: false as const, error: "forbidden" };
    }
    if (!roleRow) {
      console.warn("[parentPhoneVerify] forbidden — no admin role", {
        userId,
        familyId: link.family_id,
      });
      return { ok: false as const, error: "forbidden" };
    }

    return sendVerificationCode({ linkId: link.id, familyId: link.family_id });
  });
