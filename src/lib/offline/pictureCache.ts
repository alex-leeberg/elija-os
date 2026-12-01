/**
 * pictureCache — the active theme's pictures (and the bear portrait/video) on
 * the device, like `clipCache` does for the voice. Keyed by the stable storage
 * path (signed links expire after hours), stored as blobs in IndexedDB and
 * shown through object URLs. No service worker, no app-code caching.
 * Every function degrades to "no cache" instead of throwing.
 */
const DB_NAME = "elija-pictures";
const STORE = "blobs";

let dbPromise: Promise<IDBDatabase | null> | null = null;
function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  dbPromise ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbPromise;
}
async function get(key: string): Promise<Blob | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const r = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
      r.onsuccess = () => resolve((r.result as Blob | undefined) ?? null);
      r.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}
async function put(key: string, blob: Blob): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const r = db.transaction(STORE, "readwrite").objectStore(STORE).put(blob, key);
      r.onsuccess = () => resolve();
      r.onerror = () => resolve();
    } catch { resolve(); }
  });
}

const objectUrls = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

/** Stable key from a URL: path without the signing query. */
export function pictureKeyFromUrl(url: string): string {
  try { const u = new URL(url, "http://x"); return u.pathname; } catch { return url.split("?")[0] ?? url; }
}

/** Local object URL for a picture: device first, else download once and keep it. */
export function cachedPictureUrl(key: string, remoteUrl: string | null): Promise<string | null> {
  const hit = objectUrls.get(key);
  if (hit) return Promise.resolve(hit);
  const running = pending.get(key);
  if (running) return running;
  const task = (async () => {
    try {
      let blob = await get(key);
      if (!blob && remoteUrl) {
        const res = await fetch(remoteUrl);
        if (!res.ok) return null;
        blob = await res.blob();
        if (blob.size > 0) await put(key, blob);
      }
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      objectUrls.set(key, url);
      return url;
    } catch { return null; } finally { pending.delete(key); }
  })();
  pending.set(key, task);
  return task;
}

/** Synchronous peek (already resolved this session). */
export function peekPictureUrl(key: string): string | null { return objectUrls.get(key) ?? null; }
