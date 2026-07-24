/**
 * Supabase Realtime Presence hooks.
 *
 * Replaces the broken `elija_devices.last_seen_at` heartbeat that iOS Safari
 * (especially in Guided Access PWAs) silently throttled to once every few
 * minutes. Presence runs over the long-lived Realtime websocket so:
 *
 *   - The admin Live view sees the device flip green within ~1s of waking
 *     (we re-`track()` on visibilitychange/pageshow/online for instant
 *     republish).
 *   - The device flips offline within ~30s of going truly silent, via
 *     Realtime's server-side presence:leave timeout.
 *   - The active timer's `startedAt` ISO + duration ride along on the
 *     presence payload, so the admin can render a synchronized MM:SS pie
 *     with zero per-second DB round-trips.
 *
 * Channel naming: `device-status:${familyId}`. Per-device presence key is
 * the deviceId so multiple iPads in the same family don't collide.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { supabase } from "@/integrations/supabase/client";

export type DeviceActiveTimer = {
  /** Local optimistic id (matches metadata.local_queue_item_id on the row). */
  plannerItemId: string;
  /** Cloud planner_items.id when known. */
  cloudPlannerItemId?: string | null;
  conceptId: string;
  label: string;
  /** ISO timestamp when the timer started — drives the admin countdown. */
  startedAt: string;
  durationSeconds: number;
};

export type DevicePresencePayload = {
  deviceId: string;
  deviceName: string;
  onlineSince: string;
  activeTimer: DeviceActiveTimer | null;
};

/* -------------------------------------------------------------------------- */
/* Publisher (mounted on the iPad / kid frontend)                             */
/* -------------------------------------------------------------------------- */

export function useDevicePresence(args: {
  familyId: string | null;
  deviceId: string | null;
  deviceName: string;
}) {
  const { familyId, deviceId, deviceName } = args;
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  // Cache the last published payload so updateTimer can patch only the
  // activeTimer field without forgetting onlineSince.
  const lastPayloadRef = useRef<DevicePresencePayload | null>(null);
  const subscribedRef = useRef(false);

  const publish = useCallback(
    async (payload: DevicePresencePayload) => {
      lastPayloadRef.current = payload;
      const channel = channelRef.current;
      if (!channel || !subscribedRef.current) return;
      try {
        await channel.track(payload);
      } catch {
        /* presence track is best-effort */
      }
    },
    [],
  );

  const updateTimer = useCallback(
    (timer: DeviceActiveTimer | null) => {
      const base =
        lastPayloadRef.current ??
        ({
          deviceId: deviceId ?? "unknown",
          deviceName,
          onlineSince: new Date().toISOString(),
          activeTimer: null,
        } satisfies DevicePresencePayload);
      void publish({ ...base, activeTimer: timer });
    },
    [deviceId, deviceName, publish],
  );

  useEffect(() => {
    if (!familyId || !deviceId) return;

    let cancelled = false;
    let currentChannel: ReturnType<typeof supabase.channel> | null = null;

    const initial: DevicePresencePayload = {
      deviceId,
      deviceName,
      onlineSince: new Date().toISOString(),
      activeTimer: null,
    };
    lastPayloadRef.current = initial;

    function connect() {
      if (cancelled) return;
      // Tear down any prior channel before opening a fresh one (Safari PWA
      // often returns from background with a half-dead websocket).
      if (currentChannel) {
        try { void supabase.removeChannel(currentChannel); } catch { /* noop */ }
      }
      subscribedRef.current = false;
      const channel = supabase.channel(`device-status:${familyId}`, {
        config: { presence: { key: deviceId! } },
      });
      currentChannel = channel;
      channelRef.current = channel;
      channel.subscribe(async (status) => {
        if (cancelled) return;
        if (status === "SUBSCRIBED") {
          subscribedRef.current = true;
          await publish({
            ...(lastPayloadRef.current ?? initial),
            onlineSince: new Date().toISOString(),
          });
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          subscribedRef.current = false;
          // Backoff a touch to avoid hammering during transient outages.
          window.setTimeout(() => connect(), 1500);
        }
      });
    }

    connect();

    function refresh() {
      // If the socket died while we were backgrounded, fully reconnect.
      // Otherwise just republish a fresh onlineSince.
      if (!subscribedRef.current) {
        connect();
        return;
      }
      void publish({
        ...(lastPayloadRef.current ?? initial),
        onlineSince: new Date().toISOString(),
      });
    }
    function onVisible() {
      if (document.visibilityState === "visible") refresh();
    }
    window.addEventListener("online", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      window.removeEventListener("online", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", onVisible);
      subscribedRef.current = false;
      channelRef.current = null;
      if (currentChannel) {
        try { void supabase.removeChannel(currentChannel); } catch { /* noop */ }
      }
    };
  }, [familyId, deviceId, deviceName, publish]);

  return { updateTimer };
}

/* -------------------------------------------------------------------------- */
/* Subscriber (mounted on the admin /admin/live view)                         */
/* -------------------------------------------------------------------------- */

export type PresenceDevice = DevicePresencePayload & {
  /** Always true when present in the channel state — kept for symmetry with
   * the old DB-heartbeat shape so callers don't have to special-case. */
  isOnline: boolean;
};

export function useDevicePresenceAdmin(familyId: string | null) {
  const [devices, setDevices] = useState<PresenceDevice[]>([]);

  useEffect(() => {
    if (!familyId) {
      setDevices([]);
      return;
    }
    let cancelled = false;
    let currentChannel: ReturnType<typeof supabase.channel> | null = null;

    function connect() {
      if (cancelled) return;
      if (currentChannel) {
        try { void supabase.removeChannel(currentChannel); } catch { /* noop */ }
      }
      const channel = supabase.channel(`device-status:${familyId}`);
      currentChannel = channel;
      channel.on("presence", { event: "sync" }, () => {
        const state = channel.presenceState() as Record<string, DevicePresencePayload[]>;
        const all: PresenceDevice[] = [];
        for (const list of Object.values(state)) {
          const latest = [...list].sort((a, b) =>
            (b.onlineSince ?? "").localeCompare(a.onlineSince ?? ""),
          )[0];
          if (latest) all.push({ ...latest, isOnline: true });
        }
        setDevices(all);
      });
      channel.subscribe((status) => {
        if (cancelled) return;
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          window.setTimeout(() => connect(), 1500);
        }
      });
    }
    connect();

    function onVisible() {
      if (document.visibilityState === "visible") connect();
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", connect);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", connect);
      if (currentChannel) {
        try { void supabase.removeChannel(currentChannel); } catch { /* noop */ }
      }
    };
  }, [familyId]);

  const anyOnline = devices.length > 0;
  /** Convenience: the active timer from the first online device, if any. */
  const activeTimer = devices.find((d) => d.activeTimer)?.activeTimer ?? null;

  return { devices, anyOnline, activeTimer };
}
