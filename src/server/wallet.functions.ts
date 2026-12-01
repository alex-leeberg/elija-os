/**
 * Wallet server functions — "Insert Fish" (🐟) currency.
 *
 *   - `getWalletBalanceFn`: balance + the two pots + plan, for the Fish Center
 *   - `grantDevFishFn`: FOUNDER-only dogfooding: extra fish, or a monthly
 *     fair-use refill through `wallet_set_monthly` (never a direct write).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { GRANT_LEDGER_KIND } from "@elija-os/core/billing/walletKinds";
import { monthlyAllowance } from "@elija-os/core/billing/plans";
import { fishToCents } from "@elija-os/core/pricing/fishRates";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import { listBillingProducts } from "./billing.server";
import { isProtectedFamily, PROTECTED_FAMILY_IDS } from "@elija-os/core/billing/protectedFamilies";
import { founderNextRefill } from "@elija-os/core/billing/walletView";

const FOUNDER_FAMILY_ID = PROTECTED_FAMILY_IDS[0]!;


const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });

export interface WalletBalancePayload {
  fishBalance: number;
  monthlyFish: number;
  extraFish: number;
  accessPlan: "subscription" | "lifetime" | null;
  monthlyAllowance: number;
  lastRefillAt: string | null;
  /** Exact next refill (paid period end, or founder 1st of month); null = estimate. */
  nextRefillAt: string | null;
  /** Founder family receives the monthly pot although it is lifetime. */
  founderMonthly: boolean;
}

async function readWallet(familyId: string): Promise<WalletBalancePayload> {
  const client = supabaseAdmin as any;
  const [{ data: row }, { data: customer }, { data: refill }, products] = await Promise.all([
    client.from("wallet_balance").select("fish_balance, monthly_fish, extra_fish").eq("family_id", familyId).maybeSingle(),
    client.from("billing_customers").select("access_plan, metadata").eq("family_id", familyId).maybeSingle(),
    client
      .from("wallet_ledger")
      .select("created_at")
      .eq("family_id", familyId)
      .eq("pot", "monthly")
      .gt("fish_delta", 0)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    listBillingProducts().catch(() => []),
  ]);
  const plan = customer?.access_plan;
  return {
    fishBalance: Math.max(0, Number(row?.fish_balance ?? 0)),
    monthlyFish: Math.max(0, Number(row?.monthly_fish ?? 0)),
    extraFish: Math.max(0, Number(row?.extra_fish ?? 0)),
    accessPlan: plan === "lifetime" || plan === "subscription" ? plan : null,
    monthlyAllowance: monthlyAllowance(products),
    lastRefillAt: refill?.created_at ?? null,
    nextRefillAt: isProtectedFamily(familyId) && familyId === FOUNDER_FAMILY_ID
      ? founderNextRefill(new Date())
      : typeof customer?.metadata?.current_period_end === "string" ? customer.metadata.current_period_end : null,
    founderMonthly: familyId === FOUNDER_FAMILY_ID,
  };
}

export const getWalletBalanceFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }): Promise<WalletBalancePayload> => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return readWallet(admin.familyId);
  });

const GrantDevFishSchema = AccessTokenSchema.extend({
  fish: z.number().int().min(1).max(1_000_000),
  pot: z.enum(["extra", "monthly"]).default("extra"),
});

export const grantDevFishFn = createServerFn({ method: "POST" })
  .inputValidator((data) => GrantDevFishSchema.parse(data))
  .handler(async ({ data }): Promise<{ ok: true; fishBalance: number }> => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (!admin.isFounder) throw new Error("founder-required");
    const client = supabaseAdmin as any;
    if (data.pot === "monthly") {
      // Same path as a paid renewal: resets (never adds to) the monthly pot.
      const { error } = await client.rpc("wallet_set_monthly", {
        p_family_id: admin.familyId,
        p_target: data.fish,
        p_key: `founder:${admin.familyId}:${Date.now()}`,
        p_reason: "founder_refill",
      });
      if (error) throw new Error(`wallet-monthly-failed: ${error.message}`);
    } else {
      const { error } = await client.from("wallet_ledger").insert({
        family_id: admin.familyId,
        kind: GRANT_LEDGER_KIND,
        pot: "extra",
        fish_delta: data.fish,
        // 10-cent rule: the cents mirror must stay fish * 10.
        cents_delta: fishToCents(data.fish),
        created_by: admin.userId,
      });
      if (error) throw new Error(`wallet-grant-failed: ${error.message}`);
    }
    const wallet = await readWallet(admin.familyId);
    return { ok: true, fishBalance: wallet.fishBalance };
  });

/**
 * Bear persona — the customizable name shown wherever the AI
 * "speaks" (Hibernation notice, chat header, notifications). Read from
 * `family_settings.metadata`. Falls back to nulls; the client hook fills in
 * the localized default.
 */
export const getBearPersonaFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(
    async ({ data }): Promise<{ name: string | null; emoji: null }> => {
      const admin = await getVerifiedAdminFamily(data.accessToken);
      const client = supabaseAdmin as any;
      const { data: row } = await client
        .from("family_settings")
        .select("metadata")
        .eq("family_id", admin.familyId)
        .maybeSingle();
      const meta = (row?.metadata ?? {}) as Record<string, unknown>;
      const name = typeof meta.bear_name === "string" ? meta.bear_name.trim() : "";
      return {
        name: name.length > 0 ? name : null,
        emoji: null,
      };
    },
  );
