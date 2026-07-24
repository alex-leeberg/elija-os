/**
 * Phase 11 — Offline snapshot freshness heartbeat (server-side).
 *
 * Kid devices call this whenever they successfully cache a fresh planner or
 * live snapshot into IndexedDB. We update `elija_devices.last_snapshot_at`
 * so the `offline_snapshot_freshness` cron can flag devices that haven't
 * heartbeat'd in >24h.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHash } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export async function recordDeviceSnapshotHeartbeat(input: {
  deviceToken: string;
  slot: "planner" | "live";
  version: number;
}): Promise<{ ok: boolean; error?: string }> {
  if (!input.deviceToken) return { ok: false, error: "missing-token" };
  const client = supabaseAdmin as any;
  const tokenHash = sha256(input.deviceToken);
  const { data: session } = await client
    .from("device_sessions")
    .select("device_id, expires_at")
    .eq("session_token_hash", tokenHash)
    .eq("is_deleted", false)
    .maybeSingle();
  const row = session as { device_id?: string; expires_at?: string | null } | null;
  if (!row?.device_id) return { ok: false, error: "invalid-token" };
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, error: "expired-token" };
  }
  await client
    .from("elija_devices")
    .update({
      last_snapshot_at: new Date().toISOString(),
      last_snapshot_slot: input.slot,
      last_snapshot_version: Math.max(0, Math.floor(input.version)),
    })
    .eq("id", row.device_id);
  return { ok: true };
}
