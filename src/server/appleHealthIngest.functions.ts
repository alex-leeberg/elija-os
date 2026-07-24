import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

const Access = z.object({ accessToken: z.string().min(1) });

function genToken() {
  // 32 bytes -> 43 url-safe chars
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export const getAppleHealthIngestStatus = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { data: row } = await (supabaseAdmin as any)
      .from("family_settings")
      .select("apple_health_token, apple_health_token_set_at")
      .eq("family_id", admin.familyId)
      .maybeSingle();
    return {
      familyId: admin.familyId,
      hasToken: !!row?.apple_health_token,
      token: row?.apple_health_token ?? null,
      setAt: row?.apple_health_token_set_at ?? null,
    };
  });

export const revealAppleHealthIngestSecret = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => {
    await getVerifiedAdminFamily(data.accessToken);
    const secret = process.env.APPLE_HEALTH_INGEST_SECRET ?? null;
    return { secret, configured: !!secret };
  });

export const rotateAppleHealthIngestToken = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const token = genToken();
    const client = supabaseAdmin as any;
    const { data: existing } = await client
      .from("family_settings")
      .select("id")
      .eq("family_id", admin.familyId)
      .maybeSingle();
    if (existing?.id) {
      await client
        .from("family_settings")
        .update({
          apple_health_token: token,
          apple_health_token_set_at: new Date().toISOString(),
          updated_by: admin.userId,
        })
        .eq("id", existing.id);
    } else {
      await client.from("family_settings").insert({
        family_id: admin.familyId,
        apple_health_token: token,
        apple_health_token_set_at: new Date().toISOString(),
        created_by: admin.userId,
        updated_by: admin.userId,
      });
    }
    return { token, setAt: new Date().toISOString() };
  });
