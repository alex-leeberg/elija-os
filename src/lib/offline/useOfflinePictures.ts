/**
 * Stores the active theme's pictures on the device (see pictureCache) and
 * returns concept → playable URL, device copy first. Reports progress to the
 * offline readiness line. Only the current theme — other themes are not
 * downloaded, which is why the theme switcher hides while offline.
 */
import { useEffect, useMemo, useState } from "react";
import type { LiveMatrixAsset } from "@/lib/live/liveStateContext";
import { cachedPictureUrl, pictureKeyFromUrl } from "@/lib/offline/pictureCache";
import { reportPictures } from "@/lib/offline/offlineReadinessStore";

type Entry = { key: string; remote: string; ids: string[] };

export function useOfflinePictures(assets: LiveMatrixAsset[] | null): Map<string, string> {
  const entries = useMemo(() => {
    const byKey = new Map<string, Entry>();
    for (const m of assets ?? []) {
      const extra = m as { fallbackSignedUrl?: string | null; fallbackStoragePath?: string | null };
      const remote = m.asset?.signedUrl ?? extra.fallbackSignedUrl ?? null;
      if (!remote) continue;
      const path = m.asset?.signedUrl ? m.asset?.storagePath : extra.fallbackStoragePath;
      const key = path ? `sym:${path}` : `url:${pictureKeyFromUrl(remote)}`;
      const e = byKey.get(key) ?? { key, remote, ids: [] };
      if (m.conceptId) e.ids.push(m.conceptId);
      if (m.conceptKey) e.ids.push(m.conceptKey);
      byKey.set(key, e);
    }
    return [...byKey.values()];
  }, [assets]);

  const [local, setLocal] = useState<Map<string, string>>(() => new Map());

  useEffect(() => {
    if (assets && entries.length === 0) { reportPictures({ done: 0, total: 0 }); return; }
    if (entries.length === 0) return;
    let cancelled = false;
    void (async () => {
      let done = 0;
      const total = entries.length;
      const found = new Map<string, string>();
      // Small parallel batches: fast at home, gentle on a weak hotspot.
      for (let i = 0; i < entries.length && !cancelled; i += 6) {
        const batch = entries.slice(i, i + 6);
        const urls = await Promise.all(batch.map((e) => cachedPictureUrl(e.key, e.remote)));
        batch.forEach((e, j) => { const u = urls[j]; if (u) { found.set(e.key, u); done += 1; } });
        if (cancelled) return;
        reportPictures({ done, total });
        setLocal(new Map(found));
      }
    })();
    return () => { cancelled = true; };
  }, [entries]);

  return useMemo(() => {
    const map = new Map<string, string>();
    for (const e of entries) {
      const url = local.get(e.key) ?? e.remote;
      for (const id of e.ids) map.set(id, url);
    }
    return map;
  }, [entries, local]);
}
