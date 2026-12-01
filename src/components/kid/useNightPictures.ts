/**
 * Night pictures — one resolver for the real night screen and the Settings
 * preview, so both always show the same bedtime card and talker pictures.
 */
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { isBedtimeActivity, type NightTalkWish } from "@elija-os/core/kid/nightMode";
import { useLiveState, type LiveMatrixAsset } from "@/lib/live/liveStateContext";
import { getTalkSymbolMapFn } from "@/server/talkSymbols.functions";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";

export const WISH_LABELS: Record<NightTalkWish, string[]> = {
  book: ["buch lesen", "buch", "read a book", "book"],
  tv: ["fernsehen", "tv", "watch tv"],
  ipad: ["ipad zeit", "ipad-zeit", "ipad", "ipad time"],
  cuddle: ["kuscheln", "cuddle", "cuddling"],
  diaper: ["wickeln", "windel", "windel wechseln", "diaper", "change diaper"],
};

const urlOf = (m: LiveMatrixAsset) =>
  m.asset?.signedUrl ?? (m as { fallbackSignedUrl?: string | null }).fallbackSignedUrl ?? null;

/** Activity pictures for the bedtime card and the night wish tiles. */
export function useNightActivityPictures(assets?: LiveMatrixAsset[] | null) {
  const live = useLiveState();
  const list = assets ?? live.liveMatrixAssets ?? [];
  return useMemo(() => {
    const byLabel = new Map<string, string>();
    let bedtime: { label: string; imageUrl: string } | null = null;
    for (const m of list) {
      const url = urlOf(m);
      if (!url) continue;
      const key = (m.label ?? "").trim().toLowerCase();
      if (key && !byLabel.has(key)) byLabel.set(key, url);
      if (!bedtime && isBedtimeActivity({ label: m.label })) bedtime = { label: m.label, imageUrl: url };
    }
    const wishes: Partial<Record<NightTalkWish, string>> = {};
    for (const [wish, labels] of Object.entries(WISH_LABELS) as Array<[NightTalkWish, string[]]>) {
      const hit = labels.map((l) => byLabel.get(l)).find(Boolean);
      if (hit) wishes[wish] = hit;
    }
    return { bedtime, wishes };
  }, [list]);
}

/** Talker pictures for the preview (the Kid View already loads its own). */
export function useTalkPicturesOnce(enabled: boolean) {
  const load = useServerFn(getTalkSymbolMapFn);
  const [pictures, setPictures] = useState<Record<string, { url: string }>>({});
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken || !alive) return;
      try {
        const res = (await load({ data: { accessToken } })) as { pictures?: Record<string, { url: string }> };
        if (alive) setPictures(res?.pictures ?? {});
      } catch {
        /* pictograms stay */
      }
    })();
    return () => {
      alive = false;
    };
  }, [enabled, load]);
  return pictures;
}
