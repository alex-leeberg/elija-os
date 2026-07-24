/**
 * MRU (most-recently-used) tag ordering.
 *
 * Stores `{ tagId: lastUsedMs }` in localStorage. `bump(id)` updates the
 * timestamp; `order(ids)` returns the ids sorted with most-recently-used
 * first, then any un-bumped ids in their original order (stable).
 *
 * Capped at 50 entries to keep storage tiny.
 */
import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "elija.tagMru.v1";
const MAX_ENTRIES = 50;

type MruMap = Record<string, number>;

function read(): MruMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: MruMap = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
      }
      return out;
    }
  } catch {
    /* ignore */
  }
  return {};
}

function write(map: MruMap) {
  if (typeof window === "undefined") return;
  try {
    // Cap to top-N by recency before writing.
    const entries = Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_ENTRIES);
    const trimmed: MruMap = {};
    for (const [k, v] of entries) trimmed[k] = v;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore */
  }
}

/** Pure helper — exported so it can be unit-tested without a DOM. */
export function orderByMru<T extends string>(ids: readonly T[], mru: MruMap): T[] {
  const seen = new Set<string>();
  const ranked: { id: T; t: number; i: number }[] = [];
  ids.forEach((id, i) => {
    if (seen.has(id)) return;
    seen.add(id);
    ranked.push({ id, t: mru[id] ?? -Infinity, i });
  });
  ranked.sort((a, b) => {
    if (b.t !== a.t) return b.t - a.t;
    return a.i - b.i;
  });
  return ranked.map((r) => r.id);
}

export function useTagMru() {
  const [map, setMap] = useState<MruMap>(() => read());
  const mapRef = useRef(map);
  mapRef.current = map;

  // Cross-tab sync.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      setMap(read());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const bump = useCallback((id: string) => {
    const next = { ...mapRef.current, [id]: Date.now() };
    mapRef.current = next;
    setMap(next);
    write(next);
  }, []);

  const order = useCallback(
    <T extends string>(ids: readonly T[]): T[] => orderByMru(ids, mapRef.current),
    [],
  );

  return { bump, order, map };
}
