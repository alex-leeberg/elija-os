/**
 * Writes ONE system message into the founder's service inbox when ElevenLabs
 * runs out of credit. Families keep hearing the device voice meanwhile.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { VOICE_QUOTA_ALERT_SUBJECT, VOICE_QUOTA_ALERT_WINDOW_MS } from "@elija-os/core/voice/voiceQuota";

export async function alertVoiceQuotaExhausted(status: number): Promise<void> {
  try {
    const db = supabaseAdmin as any;
    const nowIso = new Date().toISOString();
    const sinceMs = Date.now() - VOICE_QUOTA_ALERT_WINDOW_MS;
    const { data: open } = await db
      .from("support_threads")
      .select("id, last_message_at")
      .eq("subject", VOICE_QUOTA_ALERT_SUBJECT)
      .neq("status", "closed")
      .is("deleted_at", null)
      .order("last_message_at", { ascending: false })
      .limit(1);

    const existing = open?.[0] as { id: string; last_message_at?: string } | undefined;
    if (existing?.last_message_at && Date.parse(existing.last_message_at) >= sinceMs) {
      return;
    }

    let threadId = existing?.id ?? null;
    if (!threadId) {
      const { data: thread } = await db
        .from("support_threads")
        .insert({ subject: VOICE_QUOTA_ALERT_SUBJECT, from_email: "system@elija.life", from_name: "Elija OS System", locale: "de", source: "system" })
        .select("id")
        .single();
      threadId = thread?.id ?? null;
    }
    if (!threadId) return;
    await db.from("support_messages").insert({
      thread_id: threadId,
      direction: "inbound",
      author_email: "system@elija.life",
      body:
        `ElevenLabs hat eine Aufnahme abgelehnt (Status ${status}): Das Guthaben ist aufgebraucht.\n\n` +
        "Neue Stimmen werden gerade nicht aufgenommen. Familien hören fehlende Sätze automatisch mit der Gerätestimme.\n\n" +
        "Nach dem Aufladen bitte fehlende Stimmen erneut aufnehmen lassen.",
    });
    if (existing) {
      await db
        .from("support_threads")
        .update({ status: "open", last_message_at: nowIso })
        .eq("id", threadId);
    }
  } catch (err) {
    console.error("[voice-quota-alert] failed", err);
  }
}
