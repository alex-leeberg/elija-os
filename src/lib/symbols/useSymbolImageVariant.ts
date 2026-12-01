/**
 * useSymbolImageVariant — sharp copy for ONE visible image.
 *
 * Give it the asset's storage path and the CSS width it will be painted at;
 * it returns a signed URL rendered at the matching ladder step (256/512/
 * 1024/1600) once it arrives, and `null` until then. Callers keep showing the
 * 256 px thumbnail meanwhile, so nothing ever flashes empty.
 *
 * Results are memoised per (path, width) for the lifetime of the tab minus a
 * safety margin on the one-hour signature, so scrolling back and forth or
 * re-opening the lightbox costs no extra round-trip.
 */
import { useEffect, useState } from "react";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";

import {
  signSymbolImageVariantRpc,
  symbolImageWidthFor,
  type SymbolImageWidth,
} from "./symbolImageVariant.functions";

const TTL_MS = 45 * 60 * 1000;
const cache = new Map<string, { url: string; at: number }>();

function cacheKey(storagePath: string, width: number) {
  return `${storagePath}@${width}`;
}

export function useSymbolImageVariant(
  storagePath: string | null | undefined,
  cssWidth: number,
): string | null {
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const width: SymbolImageWidth = symbolImageWidthFor(cssWidth, dpr);
  const key = storagePath ? cacheKey(storagePath, width) : null;
  const [resolved, setResolved] = useState<{ key: string; url: string } | null>(() => {
    if (!key) return null;
    const hit = cache.get(key);
    return hit && Date.now() - hit.at < TTL_MS ? { key, url: hit.url } : null;
  });

  useEffect(() => {
    if (!storagePath || !key) {
      setResolved(null);
      return;
    }
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) {
      setResolved({ key, url: hit.url });
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken || cancelled) return;
        const result = (await signSymbolImageVariantRpc({
          data: { accessToken, storagePath, width },
        })) as { signedUrl: string | null };
        if (cancelled || !result?.signedUrl) return;
        cache.set(key, { url: result.signedUrl, at: Date.now() });
        setResolved({ key, url: result.signedUrl });
      } catch {
        // Thumbnail stays on screen; sharpness is an upgrade, not a dependency.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [storagePath, key, width]);

  // Never expose the previous path's URL while a new variant is resolving.
  return resolved?.key === key ? resolved.url : null;
}

/** Test seam: drop memoised URLs (used after a theme switch). */
export function clearSymbolImageVariantCache() {
  cache.clear();
}
