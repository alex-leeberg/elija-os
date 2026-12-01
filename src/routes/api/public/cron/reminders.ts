/**
 * Reminders cron — time-precise dispatch (every minute).
 * Fires future_timeline_items where kind='reminder' once their due_date+due_time
 * has passed in the family's timezone. Logs every send to outbound_messages so
 * SMS replies ("snooze 2h") can resolve back to the right reminder.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { assertCronCaller } from "@/server/cronAuth.server";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { resolveReminderPhones } from "@/server/outboundSms.logic";
import { isSandboxBlocked } from "@/lib/demo/sandboxPolicy";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/twilio";


async function sendSms(to: string, from: string | null, body: string): Promise<{ ok: boolean; sid: string | null }> {
  const lovableKey = process.env.LOVABLE_API_KEY;
  const twilioKey = process.env.TWILIO_API_KEY;
  const fromNumber = from ?? process.env.TWILIO_FROM_NUMBER ?? null;
  if (!lovableKey || !twilioKey || !fromNumber) {
    console.warn("[reminders] twilio-creds-missing", {
      hasLovable: !!lovableKey,
      hasTwilio: !!twilioKey,
      hasFrom: !!fromNumber,
      to,
    });
    return { ok: false, sid: null };
  }
  try {
    const res = await fetch(`${GATEWAY_URL}/Messages.json`, {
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
      console.warn("[reminders] twilio-non-2xx", res.status, text.slice(0, 200));
      return { ok: false, sid: null };
    }
    const data = (await res.json().catch(() => ({}))) as { sid?: string };
    return { ok: true, sid: data?.sid ?? null };
  } catch (err) {
    console.warn("[reminders] twilio-fetch-failed", err);
    return { ok: false, sid: null };
  }
}


/** Get current wall-clock in a given IANA timezone as a comparable string YYYY-MM-DD HH:MM. */
function nowInTz(tz: string): { date: string; time: string; iso: string } {
  const d = new Date();
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const time = `${parts.hour === "24" ? "00" : parts.hour}:${parts.minute}`;
  return { date, time, iso: d.toISOString() };
}

export const Route = createFileRoute("/api/public/cron/reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await assertCronCaller(request);
        if (denied) return denied;
        const wrapped = await withGoalRun("custom_reminders", async () => {
          const client = supabaseAdmin as any;

          const { data: settingsRows } = await client
            .from("family_settings")
            .select("family_id, timezone")
            .eq("is_deleted", false);

          let webFires = 0;
          let smsFires = 0;

          for (const s of (settingsRows ?? []) as any[]) {
            const familyId = s.family_id as string;
            const tz = (s.timezone as string) || "Europe/Berlin";
            const { date: today, time: nowHHMM } = nowInTz(tz);

            const { data: items } = await client
              .from("future_timeline_items")
              .select(
                "id, title, due_date, due_time, channel, recipient_user_ids, repeat_until_done, last_fired_at",
              )
              .eq("family_id", familyId)
              .eq("is_deleted", false)
              .eq("kind", "reminder")
              .in("status", ["pending", "in_progress"])
              .not("due_date", "is", null)
              .lte("due_date", today);

            if (!items?.length) continue;

            const { data: phoneRows } = await client
              .from("parent_phone_links")
              .select("user_id, phone_e164, twilio_number")
              .eq("family_id", familyId)
              .eq("is_deleted", false);
            const phones = (phoneRows ?? []) as Array<{
              user_id: string | null;
              phone_e164: string;
              twilio_number: string | null;
            }>;

            for (const item of items as any[]) {
              if (item.due_date === today && item.due_time) {
                const dt = String(item.due_time).slice(0, 5);
                if (dt > nowHHMM) continue;
              }
              if (item.last_fired_at && !item.repeat_until_done) continue;
              if (item.last_fired_at && item.repeat_until_done) {
                const last = new Date(item.last_fired_at).getTime();
                if (Date.now() - last < 60 * 60_000) continue;
              }

              const channel = (item.channel as string) || "web";
              const recipients = (item.recipient_user_ids as string[]) || [];
              const resolution = resolveReminderPhones({
                recipientUserIds: recipients,
                phones,
                // Reminders ALWAYS fall back to all parents — this kills the
                // silent "Remind me" bug where the requested user has no phone.
                fallbackOnNoMatch: true,
              });
              if (resolution.usedFallback) {
                console.warn("[reminders] recipient_fallback_all", {
                  itemId: item.id,
                  familyId,
                  requested: recipients,
                  totalPhones: phones.length,
                });
              }
              const targetPhones = resolution.phones;
              const body = `Erinnerung: ${item.title}`;

              if (channel === "web" || channel === "both") {
                await client
                  .from("family_settings")
                  .update({ bear_unread_at: new Date().toISOString() })
                  .eq("family_id", familyId);
                await client.from("unified_messages").insert({
                  family_id: familyId,
                  user_id: null,
                  sender_type: "ai",
                  source: "web",
                  body,
                  metadata: { kind: "reminder_fire", reminder_id: item.id },
                });
                await client.from("outbound_messages").insert({
                  family_id: familyId,
                  user_id: null,
                  phone_e164: null,
                  channel: "web",
                  body,
                  related_reminder_id: item.id,
                });
                webFires++;
              }

              if (channel === "sms" || channel === "both") {
                if (targetPhones.length === 0) {
                  console.warn("[reminders] skipped: no phones for recipients", {
                    itemId: item.id,
                    familyId,
                    channel,
                    requestedRecipients: recipients,
                    reason: resolution.reason,
                  });
                } else {
                  for (const p of targetPhones) {
                    if (isSandboxBlocked(familyId, "sms-send")) break;
                    const res = await sendSms(p.phone_e164, p.twilio_number, body);
                    if (res.ok) {
                      smsFires++;
                      await client.from("outbound_messages").insert({
                        family_id: familyId,
                        user_id: p.user_id,
                        phone_e164: p.phone_e164,
                        channel: "sms",
                        body,
                        related_reminder_id: item.id,
                        twilio_sid: res.sid,
                      });
                    }
                  }
                }
              }



              await client
                .from("future_timeline_items")
                .update({
                  last_fired_at: new Date().toISOString(),
                  reminder_web_sent_at:
                    channel === "web" || channel === "both" ? new Date().toISOString() : item.reminder_web_sent_at,
                  reminder_sms_sent_at:
                    channel === "sms" || channel === "both" ? new Date().toISOString() : item.reminder_sms_sent_at,
                })
                .eq("id", item.id);
            }
          }

          return { webFires, smsFires };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
