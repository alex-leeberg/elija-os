/**
 * Server-side helper for the HTTP 402 hibernation contract.
 *
 * Any user-triggered server function that gates on the wallet should
 * call `assertWalletHasFishOrHibernate(familyId)` before running the
 * AI call. On an empty wallet it throws a `Response(402, JSON)` whose
 * body matches the shape parsed by
 * `@elija-os/core/wallet/hibernationError`, so the client's
 * `useHibernationGuard` picks it up as a Winterschlaf state instead of a
 * red error toast.
 *
 * Cron routes deliberately keep the `withAiBudget` `{ ok: false }`
 * result shape — they must never 402 into the scheduler.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  HIBERNATION_STATUS,
  serializeHibernationPayload,
} from "@elija-os/core/wallet/hibernationError";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function readBearName(familyId: string): Promise<string | null> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("family_settings")
    .select("metadata")
    .eq("family_id", familyId)
    .maybeSingle();
  const raw = data?.metadata?.bear_name;
  return typeof raw === "string" && raw.trim().length > 0 ? raw.trim() : null;
}

async function readFishBalance(familyId: string): Promise<number> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("wallet_balance")
    .select("fish_balance")
    .eq("family_id", familyId)
    .maybeSingle();
  return Math.max(0, Number(data?.fish_balance ?? 0));
}

/** Throw a 402 hibernation Response if the family wallet is empty. */
export async function assertWalletHasFishOrHibernate(
  familyId: string,
  opts: { minFish?: number; reason?: "empty-wallet" | "over-budget" } = {},
): Promise<void> {
  const minFish = Math.max(1, opts.minFish ?? 1);
  const balance = await readFishBalance(familyId);
  if (balance >= minFish) return;
  const bearName = await readBearName(familyId);
  const payload = serializeHibernationPayload({
    bearName,
    reason: opts.reason ?? "empty-wallet",
  });
  throw new Response(JSON.stringify(payload), {
    status: HIBERNATION_STATUS,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Convert a `withAiBudget` failure into a 402 hibernation Response.
 * Called from client-triggered server fns so callers can differentiate
 * "bear is out of energy" from real errors. Only the two budget-shaped
 * reasons map to hibernation; `ai-paused` and `module-disabled` are
 * user-owned toggles and should surface as normal errors.
 */
export async function throwIfHibernating(
  familyId: string,
  result: { ok: false; reason: string } | { ok: true },
): Promise<void> {
  if (result.ok) return;
  if (result.reason !== "empty-wallet" && result.reason !== "over-budget") return;
  const bearName = await readBearName(familyId);
  const payload = serializeHibernationPayload({
    bearName,
    reason: result.reason,
  });
  throw new Response(JSON.stringify(payload), {
    status: HIBERNATION_STATUS,
    headers: { "Content-Type": "application/json" },
  });
}
