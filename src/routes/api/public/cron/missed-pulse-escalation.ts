/**
 * Missed-pulse escalation cron — Pillar 4.
 *
 * Fires when the L1 daily pulse was posted today but:
 *   - the family did NOT log sleep+mood in daily_logbook_entries, AND
 *   - we have not already escalated for today.
 *
 * Sends a single SMS to ALL verified parent phones in the family with a
 * gentle nudge, claims a `daily_reminder_state` row with
 * `channel='sms'`, `level=3` so we don't double-page, and logs every
 * skipped/sent decision so the dashboard isn't blind.
 *
 * Runs every 15 min between 22:00 and 23:45 Berlin time (cron schedule
 * decides cadence; the handler is idempotent so over-scheduling is safe).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { berlinDateISO, berlinMinutesOfDay } from "@/lib/time/berlinNow";
import { type RichGoalResult, withGoalRun } from "@/server/agentWatchdog.server";
import { shouldSuppressDailyPulse } from "@/server/staleMetricNudges.logic";
import { sendTwilioSms } from "@/server/twilioGateway.server";

const ESCALATE_AFTER_MIN = 21 * 60 + 30; // 21:30 Berlin

const SMS_BODY =
  "🐻 Erinnerung: heute fehlt noch der Tagespuls (Schlaf + Stimmung). " +
  "Antworte mit z.B. 'Schlaf 4, Stimmung 3, ruhiger Tag'.";

export const Route = createFileRoute("/api/public/cron/missed-pulse-escalation")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("missed_pulse_escalation", async (): Promise<RichGoalResult<unknown>> => {
          const client = supabaseAdmin as any;
          const today = berlinDateISO();
          const nowMin = berlinMinutesOfDay();
          const warnings: string[] = [];

          if (nowMin < ESCALATE_AFTER_MIN) {
            return {
              outcome: "success_noop",
              summary: `${today} · before 21:30 Berlin (nowMin=${nowMin})`,
              warnings: [],
              result: { nowMin },
            };
          }

          // Families where L1 was already posted today (we only escalate after
          // the pulse actually went out).
          const { data: l1Rows } = await client
            .from("daily_reminder_state")
            .select("family_id")
            .eq("target_date", today)
            .eq("level", 1)
            .eq("channel", "web")
            .is("recipient_user_id", null);

          const familyIds = Array.from(
            new Set(((l1Rows ?? []) as Array<{ family_id: string }>).map((r) => r.family_id)),
          );

          let escalated = 0;
          let alreadyEscalated = 0;
          let alreadyLogged = 0;
          let smsSent = 0;
          let smsFailed = 0;

          for (const familyId of familyIds) {
            // Already escalated today?
            const { data: existing } = await client
              .from("daily_reminder_state")
              .select("family_id")
              .eq("family_id", familyId)
              .eq("target_date", today)
              .eq("level", 3)
              .eq("channel", "sms")
              .is("recipient_user_id", null)
              .maybeSingle();
            if (existing) {
              alreadyEscalated++;
              continue;
            }

            // Already logged?
            const { data: logbookRow } = await client
              .from("daily_logbook_entries")
              .select("sleep_rating, mood_rating")
              .eq("family_id", familyId)
              .eq("entry_date", today)
              .eq("is_deleted", false)
              .maybeSingle();
            if (shouldSuppressDailyPulse(logbookRow ?? null)) {
              alreadyLogged++;
              continue;
            }

            const { data: phones } = await client
              .from("parent_phone_links")
              .select("phone_e164, twilio_number, user_id")
              .eq("family_id", familyId)
              .eq("is_deleted", false)
              .not("verified_at", "is", null);

            const phoneList = (phones ?? []) as Array<{
              phone_e164: string;
              twilio_number: string | null;
              user_id: string;
            }>;

            if (phoneList.length === 0) {
              warnings.push(`family ${familyId.slice(0, 8)}: no verified phones`);
              continue;
            }

            // Claim the family-wide L3 SMS slot FIRST so re-runs are idempotent.
            const { error: claimErr } = await client.from("daily_reminder_state").insert({
              family_id: familyId,
              target_date: today,
              level: 3,
              channel: "sms",
              recipient_user_id: null,
              metadata: { source: "cron", kind: "missed_pulse_escalation", recipient_count: phoneList.length },
            });
            if (claimErr) {
              warnings.push(`family ${familyId.slice(0, 8)}: claim failed (${claimErr.message ?? "unknown"})`);
              continue;
            }

            for (const p of phoneList) {
              const res = await sendTwilioSms(p.phone_e164, p.twilio_number, SMS_BODY);
              if (res.ok) {
                smsSent++;
                await client.from("outbound_messages").insert({
                  family_id: familyId,
                  user_id: p.user_id,
                  phone_e164: p.phone_e164,
                  channel: "sms",
                  body: SMS_BODY,
                });
              } else {
                smsFailed++;
                console.warn("[missed-pulse-escalation] sms_failed", {
                  familyId,
                  to: p.phone_e164,
                });
              }
            }
            escalated++;
          }

          const didWork = escalated > 0;
          const summary = didWork
            ? `${today} · escalated=${escalated} smsSent=${smsSent}/${smsSent + smsFailed} alreadyEscalated=${alreadyEscalated} alreadyLogged=${alreadyLogged}`
            : `${today} · idle (families=${familyIds.length}, alreadyEscalated=${alreadyEscalated}, alreadyLogged=${alreadyLogged})`;

          return {
            outcome: didWork ? "success" : "success_noop",
            summary,
            warnings,
            result: { today, escalated, smsSent, smsFailed, alreadyEscalated, alreadyLogged, familyIds: familyIds.length },
          };
        });

        if (!wrapped.ok) {
          return Response.json(
            { ok: false, error: wrapped.error?.slice(0, 500), outcome: wrapped.outcome, summary: wrapped.summary },
            { status: 500 },
          );
        }
        return Response.json({
          ok: true,
          outcome: wrapped.outcome,
          summary: wrapped.summary,
          warnings: wrapped.warnings,
          ...(wrapped.result as object),
        });
      },
    },
  },
});
