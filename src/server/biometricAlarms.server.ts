/**
 * Phase 10 — Biometric alarm branch.
 *
 * Short-circuits the heartbeat brain for `health_high_hr` / `health_low_hr` /
 * `health_low_spo2` events. We don't need the LLM here: the response is
 * mechanical (SMS the parents, inject a calming activity at the top of the
 * planner queue) and must be fast.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { childFirstName } from "@elija-os/core/tenant/childName";
import { recordFamilyEvent } from "./familyEvents.server";
import { isSandboxBlocked } from "@/lib/demo/sandboxPolicy";

const TWILIO_GATEWAY = "https://connector-gateway.lovable.dev/twilio";

const HR_EVENTS = new Set([
  "health_high_hr",
  "health_low_hr",
  "health_low_spo2",
  "health_panic_compound",
]);

export function isBiometricAlarmEvent(eventType: string | null | undefined): boolean {
  return !!eventType && HR_EVENTS.has(eventType);
}

async function sendSms(to: string, from: string | null, body: string): Promise<boolean> {
  const lovableKey = process.env.LOVABLE_API_KEY;
  const twilioKey = process.env.TWILIO_API_KEY;
  const fromNumber = from ?? process.env.TWILIO_FROM_NUMBER ?? null;
  if (!lovableKey || !twilioKey || !fromNumber) return false;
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
    return res.ok;
  } catch {
    return false;
  }
}

async function smsAllParents(familyId: string, body: string) {
  if (isSandboxBlocked(familyId, "sms-send")) return { sent: 0, attempted: 0 };
  const client = supabaseAdmin as any;
  const { data: phones } = await client
    .from("parent_phone_links")
    .select("phone_e164, twilio_number")
    .eq("family_id", familyId)
    .eq("is_deleted", false);
  const list = (phones ?? []) as Array<{ phone_e164: string; twilio_number: string | null }>;
  const results = await Promise.all(
    list.map((p) => sendSms(p.phone_e164, p.twilio_number, body)),
  );
  return { sent: results.filter(Boolean).length, attempted: list.length };
}

const CALMING_CONCEPT_KEY = "calming-regulation";

async function ensureCalmingConcept(familyId: string): Promise<string | null> {
  const client = supabaseAdmin as any;
  // Prefer an existing tagged concept
  const { data: tagged } = await client
    .from("activity_concepts")
    .select("id")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .or("tags.cs.{calming},tags.cs.{regulation},tags.cs.{calm}")
    .limit(1)
    .maybeSingle();
  if (tagged?.id) return tagged.id as string;

  // Otherwise find/create our default
  const { data: existing } = await client
    .from("activity_concepts")
    .select("id")
    .eq("family_id", familyId)
    .eq("concept_key", CALMING_CONCEPT_KEY)
    .maybeSingle();
  if (existing?.id) return existing.id as string;

  const { data: created, error } = await client
    .from("activity_concepts")
    .insert({
      family_id: familyId,
      concept_key: CALMING_CONCEPT_KEY,
      label: "Beruhigung",
      category: "regulation",
      energy_impact: "charge",
      cognitive_load_int: 1,
      requires_transition_support: true,
      hyperfocus_risk: false,
      tags: ["calming", "regulation"],
      default_min_duration_seconds: 600,
    })
    .select("id")
    .single();
  if (error || !created) return null;
  return created.id as string;
}

async function injectCalmingAtTop(familyId: string): Promise<{ ok: boolean; itemId?: string }> {
  const conceptId = await ensureCalmingConcept(familyId);
  if (!conceptId) return { ok: false };
  const { appendSystemPlannedItem } = await import("./plannerSync.server");
  const today = new Date().toISOString().slice(0, 10);
  const result = await appendSystemPlannedItem({
    familyId,
    planDate: today,
    activityConceptId: conceptId,
    conceptKey: CALMING_CONCEPT_KEY,
    label: "Beruhigung",
    symbol: "🌬️",
    daySegment: "morning",
    minDurationSeconds: 600,
    insertAtTop: true,
    source: "ai",
    isLocked: true,
    aiRationale: "Biometric alarm — calming injection",
    metadata: { source: "biometric_alarm", auto_injected: true },
    // Intentionally no idempotency key: every biometric event should inject
    // a fresh calming row at the top (matches pre-Phase-2 behavior).
  });
  return result.ok && result.itemId
    ? { ok: true, itemId: result.itemId }
    : { ok: false };
}

function bodyForEvent(
  eventType: string,
  payload: Record<string, unknown> | null,
  childName: string,
): string {
  const p = payload ?? {};
  switch (eventType) {
    case "health_high_hr":
      return `🚨 ${childName} HR spike: ${p.bpm ?? "?"} bpm (>${p.threshold ?? "?"}). Beruhigungs-Aktivität wurde automatisch oben in den Plan gelegt.`;
    case "health_low_hr":
      return `⚠️ ${childName} HR niedrig: ${p.bpm ?? "?"} bpm (<${p.threshold ?? "?"}). Bitte kurz checken.`;
    case "health_low_spo2":
      return `⚠️ ${childName} SpO2 niedrig: ${p.spo2 ?? "?"}% (<${p.threshold ?? "?"}). Bitte kurz checken.`;
    case "health_panic_compound":
      return `🚨 KRITISCH ${childName}: HR-Spitze + niedriger SpO2 innerhalb ${p.window_minutes ?? 2} Min. Mögliche Hyperventilation/Panik. Bitte SOFORT checken.`;
    default:
      return `${childName} Bio-Alarm: ${eventType}`;
  }
}

export async function handleBiometricAlarm(
  familyId: string,
  eventType: string,
  payload: Record<string, unknown> | null,
): Promise<{ smsAttempted: number; smsSent: number; injectedItemId?: string }> {
  const { getActiveChildProfile } = await import("./childProfile.server");
  const childProfile = await getActiveChildProfile(familyId);
  const body = bodyForEvent(eventType, payload, childFirstName(childProfile?.displayName));

  // Inject calming activity on HR spikes AND on the compound panic event.
  const shouldInject =
    eventType === "health_high_hr" || eventType === "health_panic_compound";
  const [sms, injection] = await Promise.all([
    smsAllParents(familyId, body),
    shouldInject ? injectCalmingAtTop(familyId) : Promise.resolve({ ok: false } as const),
  ]);

  const severity: "alert" | "notable" =
    eventType === "health_panic_compound" || eventType === "health_high_hr"
      ? "alert"
      : "notable";

  await recordFamilyEvent({
    familyId,
    eventType: `biometric_alarm_${eventType}`,
    source: "system",
    severity,
    payload: {
      ...payload,
      sms_sent: sms.sent,
      sms_attempted: sms.attempted,
      injected_planner_item: injection && "itemId" in injection ? injection.itemId : null,
    },
  });

  return {
    smsAttempted: sms.attempted,
    smsSent: sms.sent,
    injectedItemId: injection && "itemId" in injection ? injection.itemId : undefined,
  };
}
