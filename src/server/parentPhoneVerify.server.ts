/**
 * Phase 8 — Parent phone verification.
 *
 * One-time per phone: PO triggers a 6-digit code → SMS via the existing
 * Twilio gateway → recipient replies "VERIFY 123456" → sms-inbound.ts flips
 * `parent_phone_links.verified_at`. Only verified, non-deleted phones are
 * eligible escalation targets in Phase 8 live failover.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHash, randomInt, timingSafeEqual } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendTwilioSms } from "@/server/twilioGateway.server";

const CODE_TTL_MS = 15 * 60_000; // 15 min
const RESEND_COOLDOWN_MS = 60_000;
const MAX_ATTEMPTS = 5;

function hashCode(code: string, linkId: string): string {
  // Salt with linkId so two links with the same 6 digits don't collide.
  return createHash("sha256").update(`${linkId}:${code}`).digest("hex");
}

function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export async function sendVerificationCode(input: {
  linkId: string;
  familyId: string;
}): Promise<{ ok: boolean; error?: string; cooldownSecondsRemaining?: number }> {
  const client = supabaseAdmin as any;

  const { data: link } = await client
    .from("parent_phone_links")
    .select("id, family_id, phone_e164, twilio_number, verified_at, verification_last_sent_at")
    .eq("id", input.linkId)
    .eq("family_id", input.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!link) return { ok: false, error: "phone-link-not-found" };
  if (link.verified_at) return { ok: false, error: "already-verified" };

  if (link.verification_last_sent_at) {
    const sinceMs = Date.now() - new Date(link.verification_last_sent_at).getTime();
    if (sinceMs < RESEND_COOLDOWN_MS) {
      return {
        ok: false,
        error: "cooldown",
        cooldownSecondsRemaining: Math.ceil((RESEND_COOLDOWN_MS - sinceMs) / 1000),
      };
    }
  }

  const code = generateCode();
  const codeHash = hashCode(code, link.id);
  const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();

  const sms = await sendTwilioSms(
    link.phone_e164,
    link.twilio_number ?? null,
    `Medo: your verification code is ${code}. Reply "VERIFY ${code}" within 15 min. Never share this code.`,
  );

  if (!sms.ok) {
    console.error("[parentPhoneVerify] twilio send failed", {
      linkId: link.id,
      to: link.phone_e164,
      gatewayStatus: sms.status ?? null,
      hadLinkFrom: !!link.twilio_number,
    });
    return { ok: false, error: "twilio-send-failed" };
  }

  await client
    .from("parent_phone_links")
    .update({
      verification_code_hash: codeHash,
      verification_code_expires_at: expiresAt,
      verification_attempts: 0,
      verification_last_sent_at: new Date().toISOString(),
    })
    .eq("id", link.id);

  return { ok: true };
}

/**
 * Called by sms-inbound.ts when a message body matches /^VERIFY\s+(\d{6})$/i.
 * Returns the family_id of the verified link on success, or null on failure.
 */
export async function tryConsumeVerificationCode(input: {
  fromPhoneCandidates: string[];
  code: string;
}): Promise<{ ok: boolean; familyId?: string; reason?: string }> {
  if (!/^\d{6}$/.test(input.code)) return { ok: false, reason: "bad-format" };
  const client = supabaseAdmin as any;

  const { data: links } = await client
    .from("parent_phone_links")
    .select("id, family_id, verification_code_hash, verification_code_expires_at, verification_attempts, verified_at")
    .in("phone_e164", input.fromPhoneCandidates)
    .eq("is_deleted", false)
    .is("verified_at", null);

  for (const link of (links ?? []) as Array<{
    id: string;
    family_id: string;
    verification_code_hash: string | null;
    verification_code_expires_at: string | null;
    verification_attempts: number | null;
    verified_at: string | null;
  }>) {
    if (!link.verification_code_hash || !link.verification_code_expires_at) continue;
    if (new Date(link.verification_code_expires_at).getTime() < Date.now()) continue;
    if ((link.verification_attempts ?? 0) >= MAX_ATTEMPTS) continue;

    const expected = Buffer.from(link.verification_code_hash);
    const got = Buffer.from(hashCode(input.code, link.id));
    let match = false;
    try {
      match = expected.length === got.length && timingSafeEqual(expected, got);
    } catch {
      match = false;
    }

    if (match) {
      await client
        .from("parent_phone_links")
        .update({
          verified_at: new Date().toISOString(),
          verification_code_hash: null,
          verification_code_expires_at: null,
        })
        .eq("id", link.id);
      return { ok: true, familyId: link.family_id };
    }

    await client
      .from("parent_phone_links")
      .update({ verification_attempts: (link.verification_attempts ?? 0) + 1 })
      .eq("id", link.id);
  }
  return { ok: false, reason: "no-match" };
}
