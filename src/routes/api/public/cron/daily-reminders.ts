/**
 * Daily reminders cron — per-caregiver Berlin-time gated.
 *
 * Architecture (rebuilt for transparency, see audit 2026-05-17):
 *   1. For each family with `daily_reminders_enabled` not explicitly off, list
 *      every caregiver who (a) has a `user_id`, (b) has not opted out of
 *      Level 1, and (c) whose `level1_web_time` preference is at or before
 *      the current Europe/Berlin wall-clock.
 *   2. For each due caregiver: try to claim
 *      `(level=1, channel='web', recipient_user_id=<them>)` in
 *      `daily_reminder_state`. If newly claimed, fire a Web Push to that
 *      caregiver's subscriptions.
 *   3. ONCE per family per day, also post a single chat message into
 *      `unified_messages` (claimed via NULL `recipient_user_id`) and bump
 *      `bear_unread_at`.
 *
 * The handler returns a rich `RichGoalResult` so the Agent Goal dashboard
 * can show "🟢 3 posted, 1 push sent" instead of the binary success that
 * masked the silent 21:00 failure for weeks.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { assertCronCaller } from "@/server/cronAuth.server";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { childFirstName } from "@elija-os/core/tenant/childName";
import { getActiveChildProfile } from "@/server/childProfile.server";
import { berlinDateISO, berlinMinutesOfDay, hhmmToMinutes } from "@/lib/time/berlinNow";
import { type RichGoalResult, withGoalRun } from "@/server/agentWatchdog.server";
import { shouldSuppressDailyPulse } from "@/server/staleMetricNudges.logic";
import { pushToUser } from "@/server/webPush.server";


function l1Body(childName: string): string {
  return `Tagesimpuls: Wie war ${childName} heute? Schlaf (1-5), Stimmung (1-5) und eine kurze Notiz reichen mir.`;
}

type Recipient = {
  userId: string;
  displayName: string;
  dueMinute: number;
};

async function loadRecipients(familyId: string): Promise<Recipient[]> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("caregiver_profiles")
    .select("user_id, display_name, reminder_prefs")
    .eq("family_id", familyId)
    .eq("is_deleted", false);
  const out: Recipient[] = [];
  for (const r of (data ?? []) as Array<{
    user_id: string | null;
    display_name: string;
    reminder_prefs: { level1_web_time?: string; opt_out_level1?: boolean } | null;
  }>) {
    if (!r.user_id) continue;
    if (r.reminder_prefs?.opt_out_level1) continue;
    const due = hhmmToMinutes(r.reminder_prefs?.level1_web_time ?? "21:00") ?? 21 * 60;
    out.push({ userId: r.user_id, displayName: r.display_name, dueMinute: due });
  }
  return out;
}

async function claimRow(opts: {
  familyId: string;
  date: string;
  recipientUserId: string | null;
  metadata: Record<string, unknown>;
}): Promise<boolean> {
  const client = supabaseAdmin as any;
  // Check existing — NULLS NOT DISTINCT index makes NULL recipient idempotent too.
  const q = client
    .from("daily_reminder_state")
    .select("recipient_user_id")
    .eq("family_id", opts.familyId)
    .eq("target_date", opts.date)
    .eq("level", 1)
    .eq("channel", "web");
  const filtered = opts.recipientUserId === null
    ? q.is("recipient_user_id", null)
    : q.eq("recipient_user_id", opts.recipientUserId);
  const { data: existing } = await filtered.maybeSingle();
  if (existing) return false;
  const { error } = await client.from("daily_reminder_state").insert({
    family_id: opts.familyId,
    target_date: opts.date,
    level: 1,
    channel: "web",
    recipient_user_id: opts.recipientUserId,
    metadata: opts.metadata,
  });
  return !error;
}

export const Route = createFileRoute("/api/public/cron/daily-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await assertCronCaller(request);
        if (denied) return denied;
        const wrapped = await withGoalRun("daily_data_harvesting", async (): Promise<RichGoalResult<unknown>> => {
          const client = supabaseAdmin as any;
          const today = berlinDateISO();
          const nowMin = berlinMinutesOfDay();
          const warnings: string[] = [];

          const { data: families } = await client
            .from("family_settings")
            .select("family_id, daily_reminders_enabled")
            .eq("is_deleted", false);

          let familiesEligible = 0;
          let chatPosted = 0;
          let pushSent = 0;
          let pushFailed = 0;
          let pushExpired = 0;
          let recipientsDue = 0;
          let recipientsAlreadyClaimed = 0;
          let recipientsNotYetDue = 0;

          for (const f of (families ?? []) as Array<{ family_id: string; daily_reminders_enabled: boolean | null }>) {
            if (f.daily_reminders_enabled === false) continue;
            familiesEligible++;
            const recipients = await loadRecipients(f.family_id);
            if (recipients.length === 0) {
              warnings.push(`family ${f.family_id.slice(0, 8)}: no eligible caregivers`);
              continue;
            }

            let anyRecipientJustClaimed = false;
            for (const r of recipients) {
              if (nowMin < r.dueMinute) {
                recipientsNotYetDue++;
                continue;
              }
              const claimed = await claimRow({
                familyId: f.family_id,
                date: today,
                recipientUserId: r.userId,
                metadata: { source: "cron", due_minute: r.dueMinute },
              });
              if (!claimed) {
                recipientsAlreadyClaimed++;
                continue;
              }
              recipientsDue++;
              anyRecipientJustClaimed = true;

              const pushRes = await pushToUser(f.family_id, r.userId);
              pushSent += pushRes.sent;
              pushFailed += pushRes.failed;
              pushExpired += pushRes.expired;
              if (pushRes.subscribers === 0) {
                warnings.push(
                  `${r.displayName} (${r.userId.slice(0, 8)}) has no Web Push subscription — chat-only.`,
                );
              }
            }

            if (!anyRecipientJustClaimed) continue;

            // Blind-trigger guard: if sleep+mood are already logged for today,
            // skip the family-wide chat (still claim the row so we don't loop).
            const { data: logbookRow } = await client
              .from("daily_logbook_entries")
              .select("sleep_rating, mood_rating")
              .eq("family_id", f.family_id)
              .eq("entry_date", today)
              .eq("is_deleted", false)
              .maybeSingle();
            if (shouldSuppressDailyPulse(logbookRow ?? null)) {
              await claimRow({
                familyId: f.family_id,
                date: today,
                recipientUserId: null,
                metadata: { source: "cron", kind: "family_chat", suppressed_reason: "already_logged" },
              });
              warnings.push(`family ${f.family_id.slice(0, 8)}: suppressed daily pulse — sleep+mood already logged.`);
              continue;
            }

            // Family-wide chat post — once per day.
            const familyClaimed = await claimRow({
              familyId: f.family_id,
              date: today,
              recipientUserId: null,
              metadata: { source: "cron", kind: "family_chat" },
            });

            if (familyClaimed) {
              const { error: chatErr } = await client.from("unified_messages").insert({
                family_id: f.family_id,
                user_id: null,
                sender_type: "ai",
                source: "web",
                body: l1Body(childFirstName((await getActiveChildProfile(f.family_id))?.displayName)),
                metadata: { channel: "web", kind: "daily_reminder_l1", target_date: today },
              });
              if (chatErr) {
                // Roll back the family claim so the next cron tick retries.
                await client
                  .from("daily_reminder_state")
                  .delete()
                  .eq("family_id", f.family_id)
                  .eq("target_date", today)
                  .eq("level", 1)
                  .eq("channel", "web")
                  .is("recipient_user_id", null);
                warnings.push(`family ${f.family_id.slice(0, 8)}: chat post failed (${chatErr.message ?? "unknown"})`);
              } else {
                chatPosted++;
                await client
                  .from("family_settings")
                  .update({ bear_unread_at: new Date().toISOString() })
                  .eq("family_id", f.family_id);
              }
            }
          }

          const didWork = chatPosted > 0 || pushSent > 0 || recipientsDue > 0;
          const summary = didWork
            ? `${today} · chat=${chatPosted} push=${pushSent}/${pushSent + pushFailed} (expired=${pushExpired}) families=${familiesEligible} dueNow=${recipientsDue}`
            : `${today} · idle (nowMin=${nowMin}, families=${familiesEligible}, notYetDue=${recipientsNotYetDue}, alreadyClaimed=${recipientsAlreadyClaimed})`;
          const outcome = didWork ? "success" : "success_noop";

          return {
            outcome,
            summary,
            warnings,
            result: {
              today,
              chatPosted,
              pushSent,
              pushFailed,
              pushExpired,
              familiesEligible,
              recipientsDue,
              recipientsNotYetDue,
              recipientsAlreadyClaimed,
              nowMin,
            },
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
