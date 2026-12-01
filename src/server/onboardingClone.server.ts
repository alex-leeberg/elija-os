/**
 * onboardingClone.server.ts — pre-populate a brand new paying customer's
 * tenant from the curated Onboarding Template.
 *
 * Called from the Stripe webhook. Two hard rules:
 *  1. Exactly once per family. Stripe retries deliveries, so the seed is
 *     claimed with a conditional UPDATE (`onboarding_seeded_at IS NULL`) —
 *     the row lock is the idempotency key, not application state.
 *  2. Never fatal. A failed seed must not fail the webhook: the customer has
 *     already paid, and a blank tenant is recoverable while a 500 loop is not.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchAllRows } from "./fetchAllRows";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ONBOARDING_TEMPLATE_FAMILY_ID } from "@/lib/demo/sandboxPolicy";
import { berlinDateISO } from "@/lib/time/berlinNow";
import { decideOnboardingSeed } from "@elija-os/core/snapshot/onboardingSeedDecision";

import { cloneTenantTables } from "./tenantClone.server";

export { ONBOARDING_TEMPLATE_FAMILY_ID };

export type OnboardingCloneResult =
  | { seeded: false; reason: string }
  | { seeded: true; inserted: Record<string, number>; warnings: string[] };

/**
 * Clone the Onboarding Template into `targetFamilyId`.
 *
 * `isNewCustomerCheckout` should be true only for the checkout that carries
 * the first paid access; renewals and top-ups must never re-seed a tenant
 * the customer has since made their own.
 */
export async function cloneOnboardingTemplate(
  targetFamilyId: string | null | undefined,
  opts: { isNewCustomerCheckout?: boolean } = {},
): Promise<OnboardingCloneResult> {
  const db = supabaseAdmin as any;

  const { data: family } = targetFamilyId
    ? await db
        .from("families")
        .select("id, onboarding_seeded_at")
        .eq("id", targetFamilyId)
        .maybeSingle()
    : { data: null };

  const decision = decideOnboardingSeed({
    targetFamilyId: family?.id ?? null,
    templateFamilyId: ONBOARDING_TEMPLATE_FAMILY_ID,
    alreadySeededAt: family?.onboarding_seeded_at ?? null,
    isNewCustomerCheckout: opts.isNewCustomerCheckout ?? true,
  });
  if (!decision.seed) return { seeded: false, reason: decision.reason };

  // Atomic claim — concurrent webhook retries race here and exactly one wins.
  const { data: claimed } = await db
    .from("families")
    .update({ onboarding_seeded_at: new Date().toISOString() })
    .eq("id", targetFamilyId)
    .is("onboarding_seeded_at", null)
    .select("id");
  if (!claimed || claimed.length === 0) return { seeded: false, reason: "already-seeded" };

  try {
    const result = await cloneTenantTables({
      sourceFamilyId: ONBOARDING_TEMPLATE_FAMILY_ID,
      targetFamilyId: targetFamilyId!,
      planDate: berlinDateISO(),
      // A brand new tenant is empty; wiping is both pointless and risky if the
      // customer already typed something between paying and the webhook.
      wipeFirst: false,
    });
    const clipWarnings = await copyBearVoiceClips(targetFamilyId!);
    return {
      seeded: true,
      inserted: result.inserted,
      warnings: [...result.warnings, ...clipWarnings],
    };

  } catch (error) {
    // Release the claim so a later retry (or a manual re-run) can seed.
    await db
      .from("families")
      .update({ onboarding_seeded_at: null })
      .eq("id", targetFamilyId);
    throw error;
  }
}

/**
 * Carry the template's BEAR clips into the new tenant.
 *
 * Why not the snapshot manifest: a clip is not configuration, it is a rendered
 * MP3 keyed by the phrase itself (`phrase_key`), so the row can be copied as-is
 * and the audio file stays shared — the asset proxy resolves a path through the
 * `voice_clips` row, not through a folder prefix. Without this, a brand new
 * customer's micro-steps are silent on the very first tap until the bear
 * re-records them.
 *
 * The child's own cloned voice is NEVER copied: it belongs to one child.
 * `concept_id` is dropped because concept ids are remapped during the clone —
 * the phrase key is the identity that matters.
 */
async function copyBearVoiceClips(targetFamilyId: string): Promise<string[]> {
  const db = supabaseAdmin as any;
  const warnings: string[] = [];
  try {
    let data: any[] = [];
    try {
      ({ data } = await fetchAllRows((from, to) =>
        db
          .from("voice_clips")
          .select("phrase_key, locale, speaker, voice_id, spoken_text, storage_path")
          .eq("family_id", ONBOARDING_TEMPLATE_FAMILY_ID)
          .eq("speaker", "bear")
          .order("id", { ascending: true })
          .range(from, to),
      ));
    } catch (error) {
      return [`voice-clips-read:${(error as Error).message}`];
    }

    const rows = ((data ?? []) as Array<Record<string, any>>).map((row) => ({
      family_id: targetFamilyId,
      phrase_key: row.phrase_key,
      locale: row.locale,
      speaker: "bear",
      voice_id: row.voice_id,
      spoken_text: row.spoken_text,
      storage_path: row.storage_path,
      concept_id: null,
    }));
    if (rows.length === 0) return warnings;

    for (let i = 0; i < rows.length; i += 200) {
      const { error: insertError } = await db
        .from("voice_clips")
        .upsert(rows.slice(i, i + 200), { onConflict: "family_id,phrase_key" });
      if (insertError) warnings.push(`voice-clips-insert:${insertError.message}`);
    }
  } catch (error) {
    warnings.push(`voice-clips-failed:${(error as Error).message}`);
  }
  return warnings;
}

