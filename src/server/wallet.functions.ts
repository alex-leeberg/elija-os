/**
 * Wallet server functions — "Insert Fish" (🐟) currency.
 *
 * Today this exposes:
 *   - `getWalletBalanceFn`: read the current family's fish balance
 *   - `grantDevFishFn`: super-admin-only dev bypass to credit the wallet
 *     for dogfooding (real Stripe top-up will be imported from the PO's
 *     other Lovable projects via cross-project knowledge transfer).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });

export const getWalletBalanceFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }): Promise<{ fishBalance: number }> => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const client = supabaseAdmin as any;
    const { data: row } = await client
      .from("wallet_balance")
      .select("fish_balance")
      .eq("family_id", admin.familyId)
      .maybeSingle();
    return { fishBalance: Math.max(0, Number(row?.fish_balance ?? 0)) };
  });

const GrantDevFishSchema = AccessTokenSchema.extend({
  fish: z.number().int().min(1).max(1_000_000),
});

export const grantDevFishFn = createServerFn({ method: "POST" })
  .inputValidator((data) => GrantDevFishSchema.parse(data))
  .handler(async ({ data }): Promise<{ ok: true; fishBalance: number }> => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (!admin.isSuperAdmin) throw new Error("super-admin-required");
    const client = supabaseAdmin as any;
    await client.from("wallet_ledger").insert({
      family_id: admin.familyId,
      kind: "dev_grant",
      fish_delta: data.fish,
      cents_delta: data.fish, // 1🐟 = 1 cent
      created_by: admin.userId,
    });
    const { data: row } = await client
      .from("wallet_balance")
      .select("fish_balance")
      .eq("family_id", admin.familyId)
      .maybeSingle();
    return { ok: true, fishBalance: Math.max(0, Number(row?.fish_balance ?? 0)) };
  });

/**
 * Bear persona — the customizable name + emoji shown wherever the AI
 * "speaks" (Hibernation notice, chat header, notifications). Read from
 * `family_settings.metadata` so we don't need a schema change for the
 * v1 wallet ship. Falls back to nulls; the client hook fills in the
 * localized default.
 */
export const getBearPersonaFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(
    async ({ data }): Promise<{ name: string | null; emoji: string | null }> => {
      const admin = await getVerifiedAdminFamily(data.accessToken);
      const client = supabaseAdmin as any;
      const { data: row } = await client
        .from("family_settings")
        .select("metadata")
        .eq("family_id", admin.familyId)
        .maybeSingle();
      const meta = (row?.metadata ?? {}) as Record<string, unknown>;
      const name = typeof meta.bear_name === "string" ? meta.bear_name.trim() : "";
      const emoji = typeof meta.bear_emoji === "string" ? meta.bear_emoji.trim() : "";
      return {
        name: name.length > 0 ? name : null,
        emoji: emoji.length > 0 ? emoji : null,
      };
    },
  );
