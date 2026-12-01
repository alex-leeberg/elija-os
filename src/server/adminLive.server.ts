/**
 * Server helpers for the /admin/live "Live Routing" dashboard.
 *
 * Phase 2 (Great Schism Resolution): completed-today now sources from
 * `planned_day_items` (Store B). Previously this read `planner_items`,
 * which produced an empty "completed today" rail after the Kid View
 * started writing completions to Store B — and broke Undo, because the
 * row the admin saw didn't exist in Store A.
 *
 * Heartbeat data continues to come from `elija_devices` (device-level
 * presence is independent of the planner data model).
 */

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { LEGACY_CONCEPT_GLYPHS } from "@/types/elija";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import { elijaDayKey } from "@elija-os/core/time/berlinNow";

export type CompletedTodayItem = {
  id: string;
  conceptId: string;
  label: string;
  symbol: string;
  completedAt: string;
  position: number;
};

export type DeviceHeartbeat = {
  deviceId: string;
  deviceName: string;
  lastSeenAt: string | null;
  isOnline: boolean;
  lastSnapshotAt: string | null;
  lastSnapshotSlot: string | null;
  lastSnapshotVersion: number | null;
};

const DEVICE_ONLINE_WINDOW_MS = 90_000; // 90s heartbeat tolerance

type CompletedBRow = {
  id: string;
  position: number | null;
  completed_at: string | null;
  symbol: string | null;
  label: string | null;
  concept_key: string | null;
  activity_concept_id: string | null;
};

export async function getLiveDashboardState(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const today = elijaDayKey();
  const client = supabaseAdmin as ReturnType<typeof Object> as typeof supabaseAdmin;

  // 1. Locate today's planned_day (may not exist yet — empty queue is valid).
  // The Demo Sandbox never has one by design: its plan is a read-time
  // projection whose items are always uncompleted, so the completed rail is
  // legitimately empty there.
  const { data: day } = await client
    .from("planned_days")
    .select("id")
    .eq("family_id", admin.familyId)
    .eq("plan_date", today)
    .eq("is_deleted", false)
    .maybeSingle();

  const completedPromise = day
    ? client
        .from("planned_day_items")
        .select(
          "id, position, completed_at, symbol, label, concept_key, activity_concept_id",
        )
        .eq("planned_day_id", day.id)
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false)
        .not("completed_at", "is", null)
        .order("completed_at", { ascending: true })
    : Promise.resolve({ data: [] as CompletedBRow[], error: null });

  const devicesPromise = client
    .from("elija_devices")
    .select(
      "id, device_name, last_seen_at, last_snapshot_at, last_snapshot_slot, last_snapshot_version",
    )
    .eq("family_id", admin.familyId)
    .eq("is_active", true)
    .eq("is_deleted", false);

  const [completedRes, devicesRes] = await Promise.all([completedPromise, devicesPromise]);

  const completedToday: CompletedTodayItem[] = ((completedRes.data ?? []) as CompletedBRow[]).map(
    (row, index) => {
      const conceptKey = row.concept_key ?? row.activity_concept_id ?? "";
      const fallbackSymbol = LEGACY_CONCEPT_GLYPHS.find(
        (symbol) => symbol.conceptId === conceptKey,
      )?.glyph;
      return {
        id: row.id,
        conceptId: conceptKey,
        label: row.label ?? "Aktivität",
        symbol: row.symbol ?? fallbackSymbol ?? "□",
        completedAt: row.completed_at ?? new Date().toISOString(),
        position: row.position ?? index,
      };
    },
  );

  const now = Date.now();
  const devices: DeviceHeartbeat[] = (devicesRes.data ?? []).map((row) => {
    const lastSeenAt = row.last_seen_at ?? null;
    const isOnline = lastSeenAt
      ? now - new Date(lastSeenAt).getTime() < DEVICE_ONLINE_WINDOW_MS
      : false;
    return {
      deviceId: row.id,
      deviceName: row.device_name ?? "Elija iPad",
      lastSeenAt,
      isOnline,
      lastSnapshotAt: row.last_snapshot_at ?? null,
      lastSnapshotSlot: row.last_snapshot_slot ?? null,
      lastSnapshotVersion: row.last_snapshot_version ?? null,
    };
  });

  return {
    familyId: admin.familyId,
    completedToday,
    devices,
  };
}
