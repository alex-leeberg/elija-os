/**
 * Phase 3 — Real-world escalation cron.
 *
 * Runs every minute. Scans `unified_messages` for unacknowledged critical
 * watchdog alerts (metadata.kind = 'watchdog_alert' AND severity = 'critical')
 * AND for unread biometric alarms (metadata starts with 'biometric_alarm_')
 * older than 5 minutes. If found and the goal's open alert hasn't already
 * been escalated, fires an SMS to the super-admin and stamps
 * `metadata.escalated_at` so we don't double-page.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";

const TWILIO_GATEWAY = "https://connector-gateway.lovable.dev/twilio";
const ESCALATE_AFTER_MS = 5 * 60_000;

async function sendSms(to: string, from: string | null, body: string): Promise<boolean> {
  const lovableKey = process.env.LOVABLE_API_KEY;
  const twilioKey = process.env.TWILIO_API_KEY;
  const fromNumber = from ?? process.env.TWILIO_FROM_NUMBER ?? null;
  if (!lovableKey || !twilioKey || !fromNumber) {
    console.warn("[escalate-unack] twilio-creds-missing", {
      hasLovable: !!lovableKey,
      hasTwilio: !!twilioKey,
      hasFrom: !!fromNumber,
    });
    return false;
  }
  try {
    const res = await fetch(`${TWILIO_GATEWAY}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": twilioKey,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: to, From: fromNumber, Body: body.slice(0, 320) }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.warn("[escalate-unack] twilio-non-2xx", res.status, text.slice(0, 200));
    }
    return res.ok;
  } catch (err) {
    console.warn("[escalate-unack] twilio-fetch-failed", err);
    return false;
  }
}


export const Route = createFileRoute("/api/public/cron/escalate-unack")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const wrapped = await withGoalRun("real_world_escalation", async () => {
          const client = supabaseAdmin as any;
          const cutoff = new Date(Date.now() - ESCALATE_AFTER_MS).toISOString();

          // Pull recent critical alert messages
          const { data: msgs } = await client
            .from("unified_messages")
            .select("id, family_id, body, metadata, occurred_at")
            .lte("occurred_at", cutoff)
            .gte("occurred_at", new Date(Date.now() - 24 * 3600_000).toISOString())
            .order("occurred_at", { ascending: false })
            .limit(200);

          let escalated = 0;
          for (const m of (msgs ?? []) as Array<{
            id: string;
            family_id: string;
            body: string;
            metadata: Record<string, unknown> | null;
          }>) {
            const meta = (m.metadata ?? {}) as Record<string, unknown>;
            const kind = String(meta.kind ?? "");
            const isWatchdogCritical =
              kind === "watchdog_alert" && meta.severity === "critical";
            const isBiometric = kind.startsWith("biometric_alarm_");
            if (!isWatchdogCritical && !isBiometric) continue;
            if (meta.escalated_at) continue;
            if (meta.read_at) continue;

            // Page ALL verified parent phones for the family — not just the
            // super-admin. Missed pulses must reach both parents.
            const { data: phones } = await client
              .from("parent_phone_links")
              .select("phone_e164, twilio_number, user_id, display_name")
              .eq("family_id", m.family_id)
              .eq("is_deleted", false)
              .not("verified_at", "is", null);

            const phoneList = (phones ?? []) as Array<{
              phone_e164: string;
              twilio_number: string | null;
              user_id: string;
              display_name: string | null;
            }>;

            if (phoneList.length === 0) {
              console.warn("[escalate-unack] no_verified_phones", { familyId: m.family_id, msgId: m.id });
              continue;
            }

            const sms = `🚨 Medo escalation: an unread ${isBiometric ? "biometric" : "watchdog"} alert is older than 5 min. Open the app.`;
            let sent = 0;
            for (const p of phoneList) {
              const ok = await sendSms(p.phone_e164, p.twilio_number, sms);
              if (ok) {
                sent++;
                await client.from("outbound_messages").insert({
                  family_id: m.family_id,
                  user_id: p.user_id,
                  phone_e164: p.phone_e164,
                  channel: "sms",
                  body: sms,
                });
              }
            }

            await client
              .from("unified_messages")
              .update({
                metadata: {
                  ...meta,
                  escalated_at: new Date().toISOString(),
                  escalated_to_count: phoneList.length,
                  escalated_sent_count: sent,
                },
              })
              .eq("id", m.id);
            escalated++;
          }
          return { escalated, scanned: (msgs ?? []).length };
        });


        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
