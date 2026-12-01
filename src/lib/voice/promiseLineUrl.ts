import { clipKey } from "@elija-os/core/voice/clipKey";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { readCachedClip, writeCachedClip } from "@/lib/voice/clipCache";
import { ensurePromiseLineFn } from "@/server/voice.functions";

const lineUrls = new Map<string, Promise<string | null>>();

/**
 * Resolves (and caches in IndexedDB) the ElevenLabs clip for a dynamic promise
 * announcement (timer, day promise, pause) at 0 fish. Shared by KidPromiseStrip,
 * ParentTalkDrawer (prewarm), and useParentTalkReceiver (playback).
 */
export function resolvePromiseLineUrl(
  text: string,
  speaker: "bear" | "child",
  locale: "de" | "en",
): Promise<string | null> {
  const trimmed = text.trim();
  if (!trimmed) return Promise.resolve(null);
  const key = `${speaker}:${locale}:${trimmed}`;
  const hit = lineUrls.get(key);
  if (hit) return hit;
  const idbKey = clipKey({ locale, speaker, voiceId: "promise", text: trimmed });
  const p = (async () => {
    try {
      const cached = await readCachedClip(idbKey);
      if (cached) return URL.createObjectURL(cached);
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        lineUrls.delete(key);
        return null;
      }
      const accessToken = await getFreshAccessToken().catch(() => null);
      if (!accessToken) {
        lineUrls.delete(key);
        return null;
      }
      const res = await Promise.race([
        ensurePromiseLineFn({ data: { accessToken, text: trimmed, speaker, locale } }),
        new Promise<{ url: null }>((r) => setTimeout(() => r({ url: null }), 9000)),
      ]);
      if (!res.url) {
        lineUrls.delete(key);
        return null;
      }
      void fetch(res.url)
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => (blob ? writeCachedClip(idbKey, blob) : undefined))
        .catch(() => undefined);
      return res.url;
    } catch {
      lineUrls.delete(key);
      return null;
    }
  })();
  lineUrls.set(key, p);
  return p;
}