/**
 * Agent Watchdog — alert ack/snooze server functions.
 *
 * Super-admins of a family can:
 *   - acknowledge   → marks `acknowledged_at/by`, closes the alert (no snooze).
 *   - snooze 1h     → closes alert, sets `metadata.snoozed_until = now+1h`,
 *                     watchdog scan won't reopen for that goal until expiry.
 *   - snooze 24h    → same, +24h.
 *
 * RLS already restricts UPDATE on agent_goal_alerts to family managers, but we
 * additionally enforce super-admin via the families.created_by check so that
 * regular caregivers can't silence SRE alarms.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const Schema = z.object({
  alertId: z.string().uuid(),
  mode: z.enum(["ack", "snooze_1h", "snooze_24h"]),
});

export const acknowledgeAlertFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => Schema.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context as { userId: string };
    const admin = supabaseAdmin as any;

    const { data: alert, error: alertErr } = await admin
      .from("agent_goal_alerts")
      .select("id, family_id, metadata")
      .eq("id", data.alertId)
      .maybeSingle();
    if (alertErr || !alert) throw new Error("Alert not found");

    const { data: fam } = await admin
      .from("families")
      .select("created_by")
      .eq("id", alert.family_id)
      .maybeSingle();
    if (!fam || fam.created_by !== userId) {
      throw new Error("Only the family super-admin can acknowledge watchdog alerts.");
    }

    const now = new Date();
    const snoozeMs =
      data.mode === "snooze_1h" ? 3_600_000 : data.mode === "snooze_24h" ? 86_400_000 : 0;
    const snoozedUntil = snoozeMs ? new Date(now.getTime() + snoozeMs).toISOString() : null;

    const nextMeta = {
      ...((alert.metadata as Record<string, unknown> | null) ?? {}),
      ...(snoozedUntil ? { snoozed_until: snoozedUntil, snoozed_by: userId } : {}),
      ack_mode: data.mode,
    };

    const { error: updErr } = await admin
      .from("agent_goal_alerts")
      .update({
        acknowledged_at: now.toISOString(),
        acknowledged_by: userId,
        closed_at: now.toISOString(),
        metadata: nextMeta,
      })
      .eq("id", data.alertId);
    if (updErr) throw new Error(updErr.message);

    return { ok: true, snoozedUntil };
  });
