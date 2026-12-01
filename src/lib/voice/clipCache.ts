/**
 * clipCache — the bear's voice on the device.
 *
 * A signed storage link lives six hours and needs the network; a child in the
 * car has neither. So every clip is downloaded once, stored as a blob in
 * IndexedDB under its content-addressed phrase key, and from then on played
 * from the device — instantly, offline, forever.
 *
 * Browser-only. Every function degrades to "no cache" instead of throwing, so
 * a private-mode or storage-full device simply falls back to the network.
 */

const DB_NAME = "elija-voice";
const DB_VERSION = 1;
const STORE = "clips";

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

function tx<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> {
  return openDb().then(
    (db) =>
      new Promise<T | null>((resolve) => {
        if (!db) {
          resolve(null);
          return;
        }
        try {
          const store = db.transaction(STORE, mode).objectStore(STORE);
          const request = run(store);
          request.onsuccess = () => resolve(request.result ?? null);
          request.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      }),
  );
}

/** Blob of an already downloaded clip, or `null` when it is not cached yet. */
export function readCachedClip(phraseKey: string): Promise<Blob | null> {
  return tx<Blob>("readonly", (store) => store.get(phraseKey) as IDBRequest<Blob>);
}

/** Store a downloaded clip for offline playback. */
export async function writeCachedClip(phraseKey: string, blob: Blob): Promise<void> {
  await tx("readwrite", (store) => store.put(blob, phraseKey) as IDBRequest<IDBValidKey>);
}

/** Remove one cached clip so the next playback fetches the fresh recording. */
export async function evictCachedClip(phraseKey: string): Promise<void> {
  await tx("readwrite", (store) => store.delete(phraseKey) as IDBRequest<undefined>);
}

/** Remove multiple cached clips (e.g. after re-recording an activity). */
export async function evictCachedClips(phraseKeys: string[]): Promise<void> {
  if (phraseKeys.length === 0) return;
  await Promise.all(phraseKeys.map((key) => evictCachedClip(key)));
}

/**
 * Local playable URL for a clip: from the device when possible, otherwise
 * downloaded once from the signed link and cached on the way through.
 * Returns `null` when the clip is neither cached nor reachable.
 */
export async function localClipUrl(
  phraseKey: string,
  signedUrl: string | null,
): Promise<string | null> {
  const cached = await readCachedClip(phraseKey);
  if (cached) return URL.createObjectURL(cached);
  if (!signedUrl) return null;
  try {
    const res = await fetch(signedUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    await writeCachedClip(phraseKey, blob);
    return URL.createObjectURL(blob);
  } catch {
    // Offline and not cached: nothing to say, and that is fine.
    return null;
  }
}
