/**
 * useKidMessages — one shared subscription to "what the child just said".
 *
 * The inbox used to live in a pill above the day plan. In the protocol view the
 * sentences belong UNDER the row they are about, so several surfaces need the
 * same rows: this hook owns the fetch, the 60-minute window re-evaluation, the
 * realtime INSERT listener and the dismiss calls.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";

import {
  activeKidMessages,
  kidMessagesSinceDayStart,
  type KidMessage,
  type KidMessageRow,
} from "@elija-os/core/kid/childMessages";
import { elijaDayStartInstant } from "@elija-os/core/planner/dayRollover";
import { supabase } from "@/integrations/supabase/client";
import { subscribeDayStamp } from "@/lib/live/dayRevisionBus";
import { subscribeKidMessagesReload } from "@/lib/kid/kidMessagesBus";
import { useElijaDayKey } from "@/lib/planner/useElijaDayKey";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { applyItemLedgerMutation, reloadLedger } from "@/lib/energy/energyLedgerStore";
import { requestEnergyLedgerReload } from "@/lib/energy/ledgerChipStore";

import { undoTalkEnergyBookingFn } from "@/server/energyLedger.functions";

import {
  dismissAllKidMessagesFn,
  dismissKidMessageFn,
  listKidMessagesFn,
} from "@/server/kidMessages.functions";

const POLL_MS = 30_000;

/** Only today's Live view passes a family id; plan days pass null and stay silent. */
export function kidMessagesEnabled(familyId: string | null | undefined): familyId is string {
  return typeof familyId === "string" && familyId.length > 0;
}

/** Plan days (not live today) never show today's talker sentences. */
export function showKidMessagesOnTimeline(mode: string, isToday: boolean): boolean {
  return mode === "live" && isToday;
}

export type UseKidMessages = {
  messages: KidMessage[];
  childName: string;
  childPhotoUrl: string | null;
  quietStartMinute: number | null;
  quietEndMinute: number | null;
  dismiss: (id: string) => Promise<void>;
  /** Parent takes ONE Talker energy booking back; the sentence stays. */
  undoEnergy: (id: string, planDate: string) => Promise<void>;
  dismissAll: () => Promise<void>;
  reload: () => Promise<void>;
};

export function useKidMessages(familyId: string | null): UseKidMessages {
  const listFn = useServerFn(listKidMessagesFn);
  const dismissFn = useServerFn(dismissKidMessageFn);
  const dismissAllFn = useServerFn(dismissAllKidMessagesFn);
  const undoEnergyFn = useServerFn(undoTalkEnergyBookingFn);

  const instanceId = useId();
  const [rows, setRows] = useState<KidMessageRow[]>([]);

  const [childName, setChildName] = useState("");
  const [childPhotoUrl, setChildPhotoUrl] = useState<string | null>(null);
  const [quietWindow, setQuietWindow] = useState<{ start: number | null; end: number | null }>({ start: null, end: null });
  const [tick, setTick] = useState(0);
  /** Start of the displayed Elija day (03:00 Berlin) as ms; 0 = not loaded yet. */
  const [dayStartMs, setDayStartMs] = useState(0);
  const [inboxStartMs, setInboxStartMs] = useState(0);
  // Re-reads itself every minute, so the inbox empties at 03:00 without a reload.
  const liveDayKey = useElijaDayKey();

  /**
   * Fingerprint of the ACTIVE talker bookings we last saw. A tap of the child
   * has to move the parent pills within seconds, so a changed fingerprint asks
   * every energy surface to reload — no page refresh, no second fetch path.
   */
  const bookingFingerprint = useRef<string | null>(null);

  const reload = useCallback(async () => {
    // Disabled (plan days, not today): never load today's sentences.
    if (!familyId) {
      setRows([]);
      return;
    }
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      const res = await listFn({ data: { accessToken } });
      setRows(res.rows as KidMessageRow[]);
      setChildName(res.childName);
      setChildPhotoUrl(res.childPhotoUrl);
      setQuietWindow((prev) =>
        prev.start === res.quietStartMinute && prev.end === res.quietEndMinute
          ? prev
          : { start: res.quietStartMinute, end: res.quietEndMinute },
      );
      const start = Date.parse(res.dayStart);
      setDayStartMs(Number.isNaN(start) ? 0 : start);
      const inbox = Date.parse((res as { inboxStart?: string }).inboxStart ?? res.dayStart);
      setInboxStartMs(Number.isNaN(inbox) ? 0 : inbox);
      const fingerprint = (res.rows as KidMessageRow[])
        .filter((row) => {
          const meta = row.metadata ?? {};
          return typeof meta.energy_booked_points === "number" && !meta.energy_undone_at;
        })
        .map((row) => `${row.id}:${row.metadata?.energy_booked_points ?? 0}`)
        .sort()
        .join("|");
      if (bookingFingerprint.current !== null && bookingFingerprint.current !== fingerprint) {
        requestEnergyLedgerReload();
      }
      bookingFingerprint.current = fingerprint;
    } catch {
      /* the timeline never breaks because of the inbox */
    }
  }, [listFn, familyId]);


  useEffect(() => {
    if (!kidMessagesEnabled(familyId)) {
      setRows([]);
      return;
    }
    void reload();
    const id = window.setInterval(() => {
      setTick((n) => n + 1);
      void reload();
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [reload, familyId]);

  useEffect(() => {
    if (!familyId) return;
    // The channel name carries the instance id: `supabase.channel()` REUSES a
    // channel with the same name, so a second mount would add a listener to an
    // already-subscribed channel and throw.
    const channel = supabase.channel(`kid-messages-${familyId}-${instanceId}`);

    channel.on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "agent_notifications",
        filter: `family_id=eq.${familyId}`,
      },
      () => void reload(),
    );
    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [familyId, reload]);

  // The demo rebuild replaces the day AND re-anchors the curated sentences.
  // Without this the inbox kept the messages of a day that no longer exists.
  useEffect(() => {
    if (!familyId) return;
    return subscribeDayStamp(familyId, () => void reload());
  }, [familyId, reload]);

  // A parent pulling tomorrow forward (or stepping back to today) moves the
  // horizon, and so does the real 03:00 rollover: both refetch immediately.
  useEffect(() => {
    if (!kidMessagesEnabled(familyId)) return;
    return subscribeKidMessagesReload(() => void reload());
  }, [familyId, reload]);
  useEffect(() => {
    if (!kidMessagesEnabled(familyId)) return;
    void reload();
  }, [liveDayKey, familyId, reload]);

  /**
   * The horizon the SCREEN uses. It is derived from the day the client already
   * shows, so 03:00 (and a parent stepping back to today) takes effect in the
   * same frame instead of waiting for the refetch. The server value only wins
   * when it is later, i.e. while a pulled-forward tomorrow is displayed.
   */
  const effectiveDayStartMs = useMemo(() => {
    const local = elijaDayStartInstant(liveDayKey).getTime();
    const day = Math.max(local, dayStartMs);
    return inboxStartMs > 0 ? Math.min(day, inboxStartMs) : day;
  }, [liveDayKey, dayStartMs, inboxStartMs]);

  const messages = useMemo<KidMessage[]>(
    () => activeKidMessages(kidMessagesSinceDayStart(rows, effectiveDayStartMs), Date.now()),
    // `tick` re-evaluates the relative timestamps without a network round-trip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, tick, effectiveDayStartMs],
  );

  const dismiss = useCallback(
    async (id: string) => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      setRows((prev) => prev.filter((r) => r.id !== id));
      await dismissFn({ data: { accessToken, messageId: id } }).catch(() => null);
    },
    [dismissFn],
  );

  /**
   * "Zurücknehmen" is a correction, not a delete: the row keeps the sentence,
   * only its energy weight is released. The account moves instantly (the same
   * ledger mutation the tick-off uses) and the server write follows.
   */
  const undoEnergy = useCallback(
    async (id: string, planDate: string) => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      setRows((prev) =>
        prev.map((row) =>
          row.id === id
            ? {
                ...row,
                metadata: {
                  ...(row.metadata ?? {}),
                  energy_undone_at: new Date().toISOString(),
                },
              }
            : row,
        ),
      );
      applyItemLedgerMutation({ kind: "delta", itemId: `talk:${id}`, delta: 0 });
      await undoEnergyFn({ data: { accessToken, notificationId: id } }).catch(() => null);
      await reloadLedger(planDate);
    },
    [undoEnergyFn],
  );

  const dismissAll = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    setRows([]);
    await dismissAllFn({ data: { accessToken } }).catch(() => null);
  }, [dismissAllFn]);

  return { messages, childName, childPhotoUrl, quietStartMinute: quietWindow.start, quietEndMinute: quietWindow.end, dismiss, undoEnergy, dismissAll, reload };
}
