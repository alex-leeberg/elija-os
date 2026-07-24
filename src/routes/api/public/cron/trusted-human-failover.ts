/**
 * Phase 7.4 — Trusted-Human Failover (DRY-RUN).
 *
 * Every 5 minutes. For each family with the goal enabled:
 *   - Find unacknowledged critical agent_goal_alerts older than 10 minutes.
 *   - Identify a "trusted human" (first family member with role admin /
 *     caregiver other than the alert opener, with a phone number on file).
 *   - DO NOT actually send SMS. Instead append a family_events row of
 *     event_type "trusted_human_failover_dryrun" describing what would
 *     have been sent.
 *
 * This collects 2 weeks of signal before Phase 8 wires Twilio for real.
 *
 * Wrapped in withGoalRun("trusted_human_failover"). Honors agent_goals.enabled.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { sendTwilioSms } from "@/server/twilioGateway.server";

const STALE_MIN = 10;

// PO-tone SMS templates — kept short (≤130 chars DE) for single-segment SMS.
const SMS_TEMPLATE_EN = (title: string, code: string) =>
  `Medo escalation: "${title}" unacknowledged ${STALE_MIN}m+. Reply ACK ${code} to close. Open the app for details.`;
const SMS_TEMPLATE_DE = (title: string, code: string) =>
  `Medo-Eskalation: "${title}" seit ${STALE_MIN}m offen. Antworte ACK ${code} zum Schließen.`;

async function processFamily(
  familyId: string,
  liveSendEnabled: boolean,
): Promise<{ would_have_escalated: number; live_sent: number }> {
  const client = supabaseAdmin as any;
  const cutoffIso = new Date(Date.now() - STALE_MIN * 60_000).toISOString();

  const { data: alerts } = await client
    .from("agent_goal_alerts")
    .select("id, kind, severity, opened_at, error, goal_id, agent_goals(slug,title)")
    .eq("family_id", familyId)
    .is("closed_at", null)
    .is("acknowledged_at", null)
    .eq("severity", "critical")
    .lt("opened_at", cutoffIso)
    .limit(10);

  if (!alerts?.length) return { would_have_escalated: 0, live_sent: 0 };

  // Caregiver preferred-language map (used to localize live-send SMS body).
  const { data: cgs } = await client
    .from("caregiver_profiles")
    .select("user_id, preferred_language")
    .eq("family_id", familyId)
    .eq("is_deleted", false);
  const langByUser = new Map<string, "de" | "en">(
    ((cgs ?? []) as Array<{ user_id: string | null; preferred_language: "de" | "en" | null }>)
      .filter((c) => !!c.user_id)
      .map((c) => [c.user_id as string, (c.preferred_language ?? "de") as "de" | "en"]),
  );

  // Find trusted humans — only VERIFIED phones are eligible for live send.
  const { data: phones } = await client
    .from("parent_phone_links")
    .select("phone_e164, display_name, user_id, twilio_number, verified_at")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .limit(5);
  const allPhones = (phones ?? []) as Array<{
    phone_e164: string;
    display_name: string | null;
    user_id: string | null;
    twilio_number: string | null;
    verified_at: string | null;
  }>;
  const verifiedPhones = allPhones.filter((p) => !!p.verified_at);
  const trustedRow = allPhones[0] ?? null;
  const trusted = trustedRow
    ? { phone_number: trustedRow.phone_e164, display_name: trustedRow.display_name, user_id: trustedRow.user_id }
    : null;

  let dryCount = 0;
  let liveCount = 0;
  for (const a of alerts) {
    // Idempotency: skip if a dry-run already exists for this alert
    const { data: existing } = await client
      .from("family_events")
      .select("id")
      .eq("family_id", familyId)
      .eq("event_type", "trusted_human_failover_dryrun")
      .eq("related_id", a.id)
      .limit(1)
      .maybeSingle();
    if (existing) continue;

    const ackCode = a.id.replace(/-/g, "").slice(0, 6);
    const title = a.agent_goals?.title ?? "Critical alert";

    await client.from("family_events").insert({
      family_id: familyId,
      event_type: "trusted_human_failover_dryrun",
      source: "agent",
      severity: "alert",
      related_id: a.id,
      payload: {
        would_have_sent_to: trusted
          ? { name: trusted.display_name, phone_masked: maskPhone(trusted.phone_number) }
          : null,
        alert_kind: a.kind,
        alert_severity: a.severity,
        alert_goal: a.agent_goals?.slug ?? null,
        alert_title: title,
        alert_error: (a.error ?? "").slice(0, 240),
        alert_opened_at: a.opened_at,
        ack_code: ackCode,
        live_send_enabled: liveSendEnabled,
        message_preview: trusted
          ? `[Medo${liveSendEnabled ? "" : " dry-run"}] ${title} unacknowledged ${STALE_MIN}m+. ACK ${ackCode} to close.`
          : `[Medo dry-run] No trusted human on file — add a phone in Family settings.`,
      },
    });
    dryCount++;

    // Phase 8 LIVE SEND — gated on per-family kill-switch + verified phone(s).
    if (liveSendEnabled && verifiedPhones.length > 0) {
      const sids: string[] = [];
      for (const p of verifiedPhones) {
        const lang: "de" | "en" = (p.user_id && langByUser.get(p.user_id)) || "de";
        const body =
          lang === "de" ? SMS_TEMPLATE_DE(title, ackCode) : SMS_TEMPLATE_EN(title, ackCode);
        // Soft-fail: never throw — withGoalRun catches the goal-level result,
        // we want every recipient attempted regardless of one failure.
        const r = await sendTwilioSms(p.phone_e164, p.twilio_number, body);
        if (r.ok && r.sid) sids.push(r.sid);
      }
      if (sids.length > 0) {
        liveCount++;
        // Record the twilio SIDs on the alert for the audit trail.
        await client
          .from("agent_goal_alerts")
          .update({
            twilio_sids: sids,
            metadata: { ack_via: "sms_pending", failover_sent_at: new Date().toISOString() },
          })
          .eq("id", a.id);
        await client.from("family_events").insert({
          family_id: familyId,
          event_type: "trusted_human_failover_live_sent",
          source: "agent",
          severity: "alert",
          related_id: a.id,
          payload: {
            ack_code: ackCode,
            recipients: verifiedPhones.length,
            twilio_sids: sids,
          },
        });
      }
    }
  }
  return { would_have_escalated: dryCount, live_sent: liveCount };
}

function maskPhone(p?: string | null): string {
  if (!p) return "";
  const digits = p.replace(/\D/g, "");
  if (digits.length <= 4) return "***";
  return `${digits.slice(0, 2)}***${digits.slice(-2)}`;
}


export const Route = createFileRoute("/api/public/cron/trusted-human-failover")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("trusted_human_failover", async () => {
          const client = supabaseAdmin as any;
          const { data: enabled } = await client
            .from("agent_goals")
            .select("family_id, metadata")
            .eq("slug", "trusted_human_failover")
            .eq("enabled", true)
            .eq("is_deleted", false);
          const rows = (enabled ?? []) as Array<{ family_id: string; metadata: Record<string, unknown> | null }>;
          const liveByFamily = new Map<string, boolean>(
            rows.map((g) => [g.family_id, (g.metadata as { live_send_enabled?: boolean } | null)?.live_send_enabled === true]),
          );
          if (rows.length === 0) return { scanned: 0, would_have_escalated: 0, live_sent: 0, skipped: "all-disabled" };
          let scanned = 0;
          let total = 0;
          let liveTotal = 0;
          for (const familyId of liveByFamily.keys()) {
            scanned++;
            const r = await processFamily(familyId, liveByFamily.get(familyId) === true);
            total += r.would_have_escalated;
            liveTotal += r.live_sent;
          }
          return { scanned, would_have_escalated: total, live_sent: liveTotal, mode: "mixed" };
        });
        if (!wrapped.ok) return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
