/**
 * useTalkBoardPrefs — the ONE live source for hidden / ordered talker tiles and
 * the family's own sentences. Kid View, child device and Plan → Talker all
 * read it, so a change shows everywhere without reload:
 *   - optimistic: the screen changes on tap, the server confirms afterwards,
 *   - realtime: other devices refetch when the talker tables change,
 *   - same tab: `notifyTalkPrefsChanged()` refetches every open view at once.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import {
  createTalkPhraseFn,
  getTalkBoardPrefsFn,
  reorderTalkSlotsFn,
  setTalkSlotNightFn,
  setTalkAreaCompactFn,
  setTalkSlotVisibilityFn,
} from "@/server/talkPrefs.functions";
import type { TalkAreaId } from "@elija-os/core/talk/talkBoard";
import { reorderAreaPrefs, toggleHiddenPref, type TalkPrefMap } from "@elija-os/core/talk/talkProEdit";

const EVENT = "elija:talk-prefs-changed";

export function notifyTalkPrefsChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

export type TalkCustomTile = { slotKey: string; areaId: TalkAreaId };

export function useTalkBoardPrefs(options?: { failedMessage?: string }) {
  const [slotPrefs, setSlotPrefs] = useState<TalkPrefMap>({});
  const [customTiles, setCustomTiles] = useState<TalkCustomTile[]>([]);
  const [pending, setPending] = useState(0);
  const fetchPrefs = useServerFn(getTalkBoardPrefsFn);
  const setVisibility = useServerFn(setTalkSlotVisibilityFn);
  const reorder = useServerFn(reorderTalkSlotsFn);
  const setNightFn = useServerFn(setTalkSlotNightFn);
  const setCompactFn = useServerFn(setTalkAreaCompactFn);
  const create = useServerFn(createTalkPhraseFn);
  const pendingRef = useRef(0);
  const failed = options?.failedMessage ?? "Hat nicht geklappt. Bitte noch einmal.";

  const reload = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      const result = (await fetchPrefs({ data: { accessToken } })) as unknown as {
        slots?: TalkPrefMap;
        custom?: Array<{ slotKey: string; areaId: string }>;
      };
      // An echo while our own write is still running must not undo the tap.
      if (pendingRef.current > 0) return;
      setSlotPrefs(result?.slots ?? {});
      setCustomTiles((result?.custom ?? []).map((r) => ({ slotKey: r.slotKey, areaId: r.areaId as TalkAreaId })));
    } catch {
      /* without preferences the board shows its derived order */
    }
  }, [fetchPrefs]);

  useEffect(() => {
    void reload();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const soon = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void reload(), 150);
    };
    window.addEventListener(EVENT, soon);
    const channel = supabase
      .channel(`talk-prefs-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "talk_slot_prefs" }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "talk_custom_phrases" }, soon)
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener(EVENT, soon);
      void supabase.removeChannel(channel);
    };
  }, [reload]);

  const run = useCallback(
    async (optimistic: () => void, rollback: TalkPrefMap, write: (token: string) => Promise<unknown>) => {
      optimistic();
      pendingRef.current += 1;
      setPending((n) => n + 1);
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("no-session");
        await write(accessToken);
      } catch {
        // Only roll back when nothing else is in flight; otherwise a stale
        // snapshot would erase newer taps — the server resync below decides.
        if (pendingRef.current === 1) setSlotPrefs(rollback);
        toast.error(failed);
      } finally {
        pendingRef.current -= 1;
        setPending((n) => n - 1);
        if (pendingRef.current === 0) notifyTalkPrefsChanged();
      }
    },
    [failed],
  );

  const setHidden = useCallback(
    (slotKey: string, hidden: boolean) => {
      const before = slotPrefs;
      return run(
        () => setSlotPrefs((p) => toggleHiddenPref(p, slotKey, hidden)),
        before,
        (accessToken) => setVisibility({ data: { accessToken, slotKey, hidden, scope: "family" } }),
      );
    },
    [run, setVisibility, slotPrefs],
  );

  const setNight = useCallback(
    (slotKey: string, available: boolean) => {
      const before = slotPrefs;
      return run(
        () =>
          setSlotPrefs((p) => ({
            ...p,
            [slotKey]: { ...p[slotKey], isHidden: p[slotKey]?.isHidden ?? false, sortIndex: p[slotKey]?.sortIndex ?? null, nightAvailable: available },
          })),
        before,
        (accessToken) => setNightFn({ data: { accessToken, slotKey, available, scope: "family" } }),
      );
    },
    [run, setNightFn, slotPrefs],
  );

  /** Small tiles for one category — optimistic, live on every device. */
  const setAreaCompact = useCallback(
    (areaId: TalkAreaId, compact: boolean) => {
      const before = slotPrefs;
      const key = `area.${areaId}`;
      return run(
        () =>
          setSlotPrefs((p) => ({
            ...p,
            [key]: { ...p[key], isHidden: p[key]?.isHidden ?? false, sortIndex: p[key]?.sortIndex ?? null, compactTiles: compact },
          })),
        before,
        (accessToken) => setCompactFn({ data: { accessToken, areaId, compact } }),
      );
    },
    [run, setCompactFn, slotPrefs],
  );

  const setOrder = useCallback(
    (slotKeys: string[]) => {
      const before = slotPrefs;
      return run(
        () => setSlotPrefs((p) => reorderAreaPrefs(p, slotKeys)),
        before,
        (accessToken) => reorder({ data: { accessToken, slotKeys, scope: "family" } }),
      );
    },
    [run, reorder, slotPrefs],
  );

  const addPhrase = useCallback(
    (areaId: TalkAreaId, text: string, locale: "de" | "en") =>
      run(
        () => undefined,
        slotPrefs,
        async (accessToken) => {
          const res = (await create({ data: { accessToken, areaId, text, locale, scope: "family" } })) as unknown as {
            slotKey?: string;
          };
          // Show the new tile right away, before the realtime echo arrives.
          const key = res?.slotKey;
          if (key) {
            setCustomTiles((tiles) =>
              tiles.some((t) => t.slotKey === key) ? tiles : [...tiles, { slotKey: key, areaId }],
            );
          }
          return res;
        },
      ),
    [run, create, slotPrefs],
  );

  return { slotPrefs, customTiles, saving: pending > 0, setHidden, setNight, setAreaCompact, setOrder, addPhrase, reload };
}
