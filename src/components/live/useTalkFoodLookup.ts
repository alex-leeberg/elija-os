/**
 * Talker food pictures for the Live chat: a "Ich möchte Toast." sentence is
 * matched against the family's food tiles (no activity needed) and gets the
 * talker's own `talk.food.*` picture. Loaded once per tab, display only.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";

import type { KidMessage } from "@elija-os/core/kid/childMessages";
import { listAutoLogOptionsFn } from "@/server/autolog.functions";
import { getTalkSymbolMapFn } from "@/server/talkSymbols.functions";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";

export type TalkFood = { key: string; label: string; isDrink: boolean; imageUrl: string | null };
type Cache = { byLabel: Map<string, TalkFood>; bySlot: Map<string, TalkFood> };

let cache: Cache | null = null;
let pending: Promise<Cache> | null = null;

const norm = (v: string) => v.toLocaleLowerCase("de").replace(/[.!?„“"]/g, "").trim();

export function useTalkFoodLookup(): (msg: KidMessage) => TalkFood | null {
  const listOptions = useServerFn(listAutoLogOptionsFn);
  const loadPictures = useServerFn(getTalkSymbolMapFn);
  const [state, setState] = useState<Cache | null>(cache);
  useEffect(() => {
    if (cache) return;
    let cancelled = false;
    pending ??= (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return { byLabel: new Map(), bySlot: new Map() };
      const [opts, pics] = await Promise.all([
        listOptions({ data: { accessToken, kind: "food", full: true } }).catch(() => ({ options: [] })),
        loadPictures({ data: { accessToken } }).catch(() => ({})) as Promise<{ pictures?: Record<string, { url?: string | null }> }>,
      ]);
      const byLabel = new Map<string, TalkFood>();
      const bySlot = new Map<string, TalkFood>();
      for (const o of opts.options ?? []) {
        const food = { key: o.key, label: o.label, isDrink: Boolean(o.isDrink), imageUrl: (o.slotKey && pics.pictures?.[o.slotKey]?.url) || null };
        byLabel.set(norm(o.label), food);
        if (o.slotKey) bySlot.set(o.slotKey, food);
      }
      cache = { byLabel, bySlot };
      return cache;
    })().finally(() => { pending = null; });
    void pending.then((c) => { if (!cancelled) setState(c); });
    return () => { cancelled = true; };
  }, [listOptions, loadPictures]);
  return (msg) => {
    if (msg.sender !== "child" || !state) return null;
    const slot = [msg.phraseId, msg.label].find((v) => v?.startsWith("talk.food.")) ?? null;
    if (slot) {
      const bySlot = state.bySlot.get(slot);
      if (bySlot) return bySlot;
    }
    const fromSentence = /^(?:ich möchte|i want(?: to)?)\s+(.+?)[.!?]*$/i.exec(msg.sentence.trim())?.[1] ?? null;
    const key = (msg.label && !msg.label.startsWith("talk.") ? msg.label : null) ?? fromSentence ?? (slot || msg.area === "food" ? msg.sentence : null);
    if (!key) return null;
    const n = norm(key);
    // Family wordings like "Wasser trinken" / "Toast essen" still name the tile.
    const bare = n.replace(/\s+(?:trinken|essen|to drink|to eat)$/i, "").replace(/^(?:to drink|to eat|drink|eat)\s+/i, "").trim();
    return state.byLabel.get(n) ?? state.byLabel.get(bare) ?? null;
  };
}
