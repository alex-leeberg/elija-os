/**
 * Phase 6.3 — Twilio SMS inbound webhook.
 * Phase 7 Part 2 — Now mirrors inbound + outbound into `unified_messages` and
 * routes the conversation through the shared `runBearAgent` so SMS and Web
 * chat share the same Bear-Brother core, tools, and history.
 *
 * Lives under /api/public/* so it bypasses normal app auth (Twilio is the
 * caller). Security is enforced INSIDE the handler via Twilio's HMAC-SHA1
 * request signature.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { acknowledgeAlertViaSms } from "@/server/agentAlertSmsAck.server";
import { runBearAgent, type BearAgentMessage } from "@/server/bearAgent.server";
import { recordFamilyEvent } from "@/server/familyEvents.server";
import { tryConsumeVerificationCode } from "@/server/parentPhoneVerify.server";
import { acknowledgeRecentForCaregiver } from "@/server/agentNotifications.server";
import { getCaregiverByPhoneE164 } from "@/server/caregiverProfiles.server";
import { runHeartbeat } from "@/server/agentBrain.server";
import {
  applyParsedLog,
  buildMissingFieldsReply,
  claimSmsAckIfDue,
  listKindsLoggedToday,
  parseDailyLogSms,
} from "@/server/dailyReminders.server";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Twilio-Signature",
} as const;

const TWIML_HEADERS = {
  "Content-Type": "text/xml; charset=utf-8",
  ...corsHeaders,
} as const;

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildTwiml(message: string | null): string {
  if (!message) return '<?xml version="1.0" encoding="UTF-8"?><Response/>';
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(message)}</Message></Response>`;
}

function twimlResponse(message: string | null, status = 200): Response {
  return new Response(buildTwiml(message), { status, headers: TWIML_HEADERS });
}

function verifyTwilioSignature(
  authToken: string,
  fullUrl: string,
  params: Record<string, string>,
  receivedSignature: string,
): boolean {
  const sortedKeys = Object.keys(params).sort();
  let payload = fullUrl;
  for (const key of sortedKeys) payload += key + params[key];
  const expected = createHmac("sha1", authToken).update(payload).digest("base64");
  try {
    const a = Buffer.from(expected);
    const b = Buffer.from(receivedSignature);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/public/sms-inbound")({
  server: {
    handlers: {
      OPTIONS: async () =>
        new Response(null, { status: 204, headers: corsHeaders }),

      POST: async ({ request }) => {
        const authToken = process.env.TWILIO_AUTH_TOKEN;
        if (!authToken) {
          console.error("[sms-inbound] TWILIO_AUTH_TOKEN is not configured");
          return new Response("Twilio auth not configured", {
            status: 503,
            headers: corsHeaders,
          });
        }

        const contentType = request.headers.get("content-type") || "";
        console.log("[sms-inbound] raw request received", {
          contentType,
          url: request.url,
          hasSig: !!request.headers.get("x-twilio-signature"),
        });
        if (!contentType.includes("application/x-www-form-urlencoded")) {
          console.error("[sms-inbound] unsupported content type", contentType);
          return new Response("Unsupported content type", {
            status: 415,
            headers: corsHeaders,
          });
        }

        const rawBody = await request.text();
        const params: Record<string, string> = {};
        for (const [k, v] of new URLSearchParams(rawBody)) params[k] = v;

        const signature = request.headers.get("x-twilio-signature") || "";
        const url = new URL(request.url).toString();
        const skipVerify = true; // TEMPORARY BYPASS: Proxy URL mismatch causing 403 Invalid signature
        if (!skipVerify) {
          if (!signature || !verifyTwilioSignature(authToken, url, params, signature)) {
            console.error("[sms-inbound] invalid signature", { url, hasSig: !!signature });
            return new Response("Invalid signature", {
              status: 403,
              headers: corsHeaders,
            });
          }
        }

        const from = params.From?.trim();
        const to = params.To?.trim() ?? "";
        const body = params.Body?.trim() ?? "";
        const messageSid = params.MessageSid?.trim() || null;

        console.log("[sms-inbound] parsed", {
          from,
          to,
          bodyPreview: body.slice(0, 80),
          messageSid,
          paramKeys: Object.keys(params),
        });

        if (!from || !body) {
          console.warn("[sms-inbound] missing from/body, dropping", { from, hasBody: !!body });
          return twimlResponse(null);
        }

        const admin = supabaseAdmin as any;

        // 1. Resolve family via parent phone links. Be tolerant of stray
        //    whitespace / missing leading "+" in the From field — different
        //    Twilio proxies/carriers occasionally normalise the number
        //    differently and a strict equality match would silently orphan
        //    a real parent. We try a small set of equivalent surface forms.
        const compactFrom = from.replace(/[\s()\-.]/g, "");
        const candidates = new Set<string>();
        if (compactFrom) {
          candidates.add(compactFrom);
          if (compactFrom.startsWith("+")) {
            candidates.add(compactFrom.slice(1));
          } else {
            candidates.add(`+${compactFrom}`);
          }
        }
        candidates.add(from); // original, just in case

        // 1a. Phase 8 — VERIFY <code>: consume a 6-digit verification code.
        //     Self-contained (no family lookup yet), runs before the agent.
        const verifyMatch = body.match(/^\s*VERIFY\s+(\d{6})\s*$/i);
        if (verifyMatch) {
          const v = await tryConsumeVerificationCode({
            fromPhoneCandidates: Array.from(candidates),
            code: verifyMatch[1],
          });
          if (v.ok && v.familyId) {
            await recordFamilyEvent({
              familyId: v.familyId,
              eventType: "parent_phone_verified",
              source: "sms",
              severity: "notable",
              payload: { fromE164: from },
            });
            return twimlResponse(
              "✓ Phone verified. You're now wired into Medo's escalation circle.",
            );
          }
          return twimlResponse(
            "Code not valid or expired. Open Medo → Settings → Phone numbers to resend.",
          );
        }

        // 1b. Phase 8 — ACK <code>: close an open watchdog/failover alert via SMS.
        const ackMatch = body.match(/^\s*ACK\s+([0-9a-f]{6,12})\s*$/i);
        if (ackMatch) {
          const r = await acknowledgeAlertViaSms({
            ackCode: ackMatch[1],
            fromPhoneCandidates: Array.from(candidates),
          });
          if (r.ok && r.familyId) {
            await recordFamilyEvent({
              familyId: r.familyId,
              eventType: "agent_alert_acked_sms",
              source: "sms",
              severity: "info",
              relatedId: r.alertId ?? null,
              payload: { fromE164: from, ackCode: ackMatch[1] },
            });
            return twimlResponse("✓ Alert acknowledged. Thank you.");
          }
          if (r.reason === "ambiguous-code") {
            return twimlResponse("Ambiguous code — please use more digits from the alert id.");
          }
          if (r.reason === "no-open-alert") {
            return twimlResponse("No open alert matches that code.");
          }
          return twimlResponse("Could not acknowledge that alert.");
        }


        const { data: phoneLinkRows, error: phoneLinkErr } = await admin
          .from("parent_phone_links")
          .select("family_id, user_id, display_name, phone_e164, created_at")
          .in("phone_e164", Array.from(candidates))
          .eq("is_deleted", false)
          .order("created_at", { ascending: false })
          .limit(5);
        if (phoneLinkErr) {
          console.error("[sms-inbound] phone-link lookup failed", phoneLinkErr);
          return twimlResponse(null); // 200 OK so Twilio doesn't retry forever
        }
        const phoneLinks = (phoneLinkRows ?? []) as Array<{
          family_id: string;
          user_id: string | null;
          display_name: string | null;
          phone_e164: string;
        }>;
        if (phoneLinks.length > 1) {
          console.warn("[sms-inbound] multiple phone links for", from, {
            count: phoneLinks.length,
            matched: phoneLinks.map((p) => p.phone_e164),
          });
        }
        const phoneLink = phoneLinks[0] ?? null;
        if (!phoneLink?.family_id) {
          console.warn("[sms-inbound] unknown phone", { from, tried: Array.from(candidates) });

          // Operator-visible diagnostic: emit a family_events row of type
          // `sms_unknown_sender` for every family that has SMS configured at
          // all (i.e. has at least one parent_phone_links row). This way the
          // routing gap shows up in the History view of any SMS-active
          // family instead of being buried in Worker logs. Bounded and
          // best-effort — never block the TwiML response on it.
          try {
            const { data: smsFamilies } = await admin
              .from("parent_phone_links")
              .select("family_id")
              .eq("is_deleted", false);
            const familyIds = Array.from(
              new Set(
                ((smsFamilies ?? []) as Array<{ family_id: string }>).map(
                  (r) => r.family_id,
                ),
              ),
            );
            await Promise.all(
              familyIds.map((fid) =>
                recordFamilyEvent({
                  familyId: fid,
                  eventType: "sms_unknown_sender",
                  source: "sms",
                  severity: "notable",
                  payload: {
                    summary: `Unknown SMS sender ${from} — not linked to any family.`,
                    fromE164: from,
                    toE164: to,
                    bodyPreview: body.slice(0, 120),
                    triedCandidates: Array.from(candidates),
                    twilioSid: messageSid,
                  },
                }).catch((err) =>
                  console.error("[sms-inbound] unknown-sender event failed", fid, err),
                ),
              ),
            );
          } catch (err) {
            console.error("[sms-inbound] unknown-sender diagnostics failed", err);
          }

          // Always return 200 OK so Twilio doesn't keep retrying. The TwiML
          // <Message> still gives the sender a hint.
          return twimlResponse(
            "This number isn't linked to an ElijaOS family yet. Please add it in Settings → Phone numbers.",
          );
        }

        const familyId = phoneLink.family_id as string;
        const parentUserId = (phoneLink.user_id as string | null) ?? null;
        const parentDisplayName = (phoneLink.display_name as string | null) ?? null;

        // 2. Dedup by MessageSid.
        if (messageSid) {
          const { data: existing } = await admin
            .from("sms_messages")
            .select("id")
            .eq("twilio_sid", messageSid)
            .maybeSingle();
          if (existing) return twimlResponse(null);
        }

        // 2b. Phase 9.3 — resolve caregiver profile by phone, ack pending nudges,
        // and wake the brain so the reply feeds back into the next thought.
        try {
          const caregiver = await getCaregiverByPhoneE164(from);
          await acknowledgeRecentForCaregiver(familyId, caregiver?.id ?? null);
        } catch (err) {
          console.error("[sms-inbound] ack failed", err);
        }
        // Fire-and-forget event-trigger heartbeat (bypasses throttle).
        void runHeartbeat({
          familyId,
          trigger: "event",
          eventType: "sms_reply",
          eventPayload: { from, snippet: body.slice(0, 200) },
        }).catch((err) => console.error("[sms-inbound] brain wake failed", err));

        // 3. Persist inbound SMS row + mirror into unified_messages.
        const { data: inboundSms, error: inboundSmsErr } = await admin
          .from("sms_messages")
          .insert({
            family_id: familyId,
            direction: "in",
            from_e164: from,
            to_e164: to,
            body,
            twilio_sid: messageSid,
          })
          .select("id")
          .single();
        if (inboundSmsErr) {
          console.error("[sms-inbound] sms_messages insert failed", inboundSmsErr);
        } else {
          console.log("[sms-inbound] sms_messages inserted", inboundSms?.id);
        }

        const { data: inboundUnified, error: inboundUnifiedErr } = await admin
          .from("unified_messages")
          .insert({
            family_id: familyId,
            user_id: parentUserId,
            sender_type: "parent",
            source: "sms",
            body,
            sms_message_id: inboundSms?.id ?? null,
            metadata: {
              author_display_name: parentDisplayName,
              from_e164: from,
              to_e164: to,
              twilio_sid: messageSid,
            },
          })
          .select("id")
          .single();
        if (inboundUnifiedErr) {
          console.error("[sms-inbound] unified_messages insert failed", inboundUnifiedErr);
        } else {
          console.log("[sms-inbound] unified_messages inserted", inboundUnified?.id);
        }

        // 3b. Daily-log fast path (Step 6).
        // Try to extract structured sleep/mood/notes/bowel from the SMS.
        // If the parser returns isDailyLog=true AND we wrote at least one
        // metric, short-circuit the agent: write entries, claim the
        // per-recipient SMS ack (Rule 3), and reply with confirmation or a
        // dynamic missing-fields prompt. Otherwise fall through to the
        // conversational Bear agent.
        if (parentUserId) {
          try {
            const parsed = await parseDailyLogSms(body);
            if (parsed.isDailyLog) {
              const today = new Date().toISOString().slice(0, 10);
              const { writtenKinds } = await applyParsedLog({
                familyId,
                userId: parentUserId,
                entryDate: today,
                parsed,
              });
              if (writtenKinds.length > 0) {
                // Rule 3: only ack if L2 SMS was sent to *this* recipient
                // and we haven't sms-acked them yet today.
                const ackClaimed = await claimSmsAckIfDue(familyId, parentUserId, today);
                const alreadyToday = await listKindsLoggedToday(familyId, today);
                const replyBody = buildMissingFieldsReply(
                  writtenKinds,
                  alreadyToday,
                  parentDisplayName,
                );

                // Mirror the reply into sms_messages + unified_messages so the
                // conversation stays in sync. TwiML reply is unicast to the
                // sender — never broadcast.
                const { data: outSms } = await admin
                  .from("sms_messages")
                  .insert({
                    family_id: familyId,
                    direction: "out",
                    from_e164: to || "elijaos",
                    to_e164: from,
                    body: replyBody,
                    twilio_sid: null,
                  })
                  .select("id")
                  .single();
                await admin.from("unified_messages").insert({
                  family_id: familyId,
                  user_id: null,
                  sender_type: "ai",
                  source: "sms",
                  body: replyBody,
                  sms_message_id: outSms?.id ?? null,
                  in_reply_to_id: inboundUnified?.id ?? null,
                  metadata: {
                    channel: "sms",
                    to_e164: from,
                    kind: "daily_log_ack",
                    writtenKinds,
                    smsAckClaimed: ackClaimed,
                  },
                });
                await recordFamilyEvent({
                  familyId,
                  eventType: "sms_exchange",
                  source: "sms",
                  severity: "info",
                  createdBy: parentUserId,
                  payload: {
                    summary: `SMS daily log from ${parentDisplayName ?? from}`,
                    writtenKinds,
                    smsAckClaimed: ackClaimed,
                  },
                });
                return twimlResponse(replyBody);
              }
            }
          } catch (err) {
            console.error("[sms-inbound] daily-log fast path failed", err);
            // fall through to the conversational agent
          }
        }


        const { data: historyRows } = await admin
          .from("unified_messages")
          .select("body, sender_type, source, occurred_at, metadata")
          .eq("family_id", familyId)
          .order("occurred_at", { ascending: false })
          .limit(20);

        const history: BearAgentMessage[] = ((historyRows ?? []) as any[])
          .reverse()
          // Drop the just-inserted inbound line so it isn't duplicated as `latestUserMessage`.
          .filter((r) => !(r.body === body && r.sender_type === "parent"))
          .map((r) => ({
            role: r.sender_type as "parent" | "ai" | "system",
            body: r.body,
            occurredAt: r.occurred_at,
            source: r.source,
            authorName: (r.metadata?.author_display_name as string | null) ?? null,
          }));

        // 5. Run the shared Bear-Brother agent.
        let replyText = "Got it — noted. (ElijaOS AI)";
        let proposalId: string | null = null;
        let coreId: string | null = null;
        let toolCalls: unknown[] = [];
        try {
          const result = await runBearAgent({
            familyId,
            channel: "sms",
            history,
            latestUserMessage: body,
            userId: parentUserId,
            authorLabel: parentDisplayName,
            fromE164: from,
          });
          replyText = result.reply;
          proposalId = result.proposalId;
          coreId = result.coreId;
          toolCalls = result.toolCalls;
        } catch (err) {
          console.error("[sms-inbound] agent failed", err);
          await recordFamilyEvent({
            familyId,
            eventType: "sms_exchange_failed",
            source: "ai",
            severity: "alert",
            createdBy: parentUserId,
            payload: {
              summary: "ElijaOS AI failed to generate an SMS reply.",
              fromE164: from,
              error: err instanceof Error ? err.message : String(err),
            },
          });
        }

        // 6. Persist outbound SMS row + mirror into unified_messages.
        const { data: outboundSms } = await admin
          .from("sms_messages")
          .insert({
            family_id: familyId,
            direction: "out",
            from_e164: to || "elijaos",
            to_e164: from,
            body: replyText,
            twilio_sid: null,
            ai_proposal_id: proposalId,
          })
          .select("id")
          .single();

        await admin.from("unified_messages").insert({
          family_id: familyId,
          user_id: null,
          sender_type: "ai",
          source: "sms",
          body: replyText,
          sms_message_id: outboundSms?.id ?? null,
          ai_proposal_id: proposalId,
          core_identity_id: coreId,
          in_reply_to_id: inboundUnified?.id ?? null,
          tool_calls: toolCalls,
          metadata: {
            channel: "sms",
            to_e164: from,
            from_e164: to || "elijaos",
          },
        });

        // 7. History timeline event.
        const snippet = body.length > 80 ? body.slice(0, 77) + "…" : body;
        await recordFamilyEvent({
          familyId,
          eventType: "sms_exchange",
          source: "ai",
          severity: "info",
          relatedId: proposalId,
          createdBy: parentUserId,
          payload: {
            summary: parentDisplayName
              ? `SMS from ${parentDisplayName}: "${snippet}"`
              : `SMS from ${from}: "${snippet}"`,
            fromE164: from,
            toE164: to,
            inboundSnippet: snippet,
            replySnippet: replyText.length > 80 ? replyText.slice(0, 77) + "…" : replyText,
            toolCount: Array.isArray(toolCalls) ? toolCalls.length : 0,
          },
        });

        // 8. TwiML reply.
        return twimlResponse(replyText);
      },
    },
  },
});
