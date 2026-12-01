/**
 * Phase 8 — Shared Twilio gateway helper.
 *
 * Reuses the EXISTING Lovable Twilio connector (no new infrastructure).
 * Authentication: LOVABLE_API_KEY + TWILIO_API_KEY headers; `From` falls back
 * to TWILIO_FROM_NUMBER. The gateway prepends the Account SID prefix.
 *
 * This is the canonical helper for any NEW Twilio caller. Existing callers
 * (escalate-unack, reminders, biometricAlarms, agentWatchdog) keep their
 * inline copies for now to avoid a refactor blast.
 */
import { assertSandboxAllowed } from "@/server/demoSandbox.server";

const TWILIO_GATEWAY = "https://connector-gateway.lovable.dev/twilio";

export type TwilioSendResult = { ok: boolean; sid: string | null; status?: number };

export async function sendTwilioSms(
  to: string,
  from: string | null,
  body: string,
  opts?: { familyId?: string | null },
): Promise<TwilioSendResult> {
  // No real SMS may ever leave the public demo sandbox.
  assertSandboxAllowed(opts?.familyId, "sms-send");
  const lovableKey = process.env.LOVABLE_API_KEY;
  const twilioKey = process.env.TWILIO_API_KEY;
  const fromNumber = from ?? process.env.TWILIO_FROM_NUMBER ?? null;
  if (!lovableKey || !twilioKey || !fromNumber) {
    console.warn("[twilio-gateway] twilio-creds-missing", {
      hasLovable: !!lovableKey,
      hasTwilio: !!twilioKey,
      hasFrom: !!fromNumber,
      to,
    });
    return { ok: false, sid: null };
  }

  try {
    const res = await fetch(`${TWILIO_GATEWAY}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": twilioKey,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        To: to,
        From: fromNumber,
        Body: body.slice(0, 1500),
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error("[twilio-gateway] non-2xx", res.status, text.slice(0, 200));
      return { ok: false, sid: null, status: res.status };
    }
    const data = (await res.json().catch(() => ({}))) as { sid?: string };
    return { ok: true, sid: data?.sid ?? null, status: res.status };
  } catch (err) {
    console.error("[twilio-gateway] fetch failed", err);
    return { ok: false, sid: null };
  }
}
