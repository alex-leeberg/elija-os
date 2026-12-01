/**
 * Flugmodus-Garantie for the talker: the last picture map and the family's
 * own sentence wordings, kept on the device so an offline reload still shows
 * the familiar tiles. Picture blobs go through `pictureCache` (IndexedDB).
 * Read-only mirror — never written back, no outbox.
 */
import { cachedPictureUrl, pictureKeyFromUrl } from "@/lib/offline/pictureCache";

type TalkPictures = Record<string, { url: string; altText: string }>;
type Stored = { pictures: Record<string, { key: string; altText: string }> };

const PICS = "elija.offline.talkPictures.v1";
const WORDS = "elija.offline.talkWordings.v1";

/** Store the map and download every picture once (small batches). */
export async function storeTalkPictures(pictures: TalkPictures): Promise<void> {
  const stored: Stored = { pictures: {} };
  const list = Object.entries(pictures).filter(([, p]) => Boolean(p?.url));
  for (const [slot, p] of list) stored.pictures[slot] = { key: `talk:${pictureKeyFromUrl(p.url)}`, altText: p.altText };
  try { localStorage.setItem(PICS, JSON.stringify(stored)); } catch { /* full */ }
  for (let i = 0; i < list.length; i += 6) {
    await Promise.all(list.slice(i, i + 6).map(([slot, p]) => cachedPictureUrl(stored.pictures[slot]!.key, p.url)));
  }
}

/** Device copies of the last talker pictures (only what is already stored). */
export async function restoreTalkPictures(): Promise<TalkPictures | null> {
  try {
    const raw = localStorage.getItem(PICS);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Stored;
    const out: TalkPictures = {};
    await Promise.all(Object.entries(stored.pictures ?? {}).map(async ([slot, p]) => {
      const url = await cachedPictureUrl(p.key, null);
      if (url) out[slot] = { url, altText: p.altText };
    }));
    return out;
  } catch { return null; }
}

export function storeTalkWordings(locale: string, wordings: Record<string, string>) {
  try { localStorage.setItem(`${WORDS}.${locale}`, JSON.stringify(wordings)); } catch { /* full */ }
}
export function restoreTalkWordings(locale: string): Record<string, string> | null {
  try { const raw = localStorage.getItem(`${WORDS}.${locale}`); return raw ? (JSON.parse(raw) as Record<string, string>) : null; } catch { return null; }
}
