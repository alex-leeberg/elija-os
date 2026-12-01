/**
 * announceOnce — "Jetzt X" is said once per card and day on a device, even
 * when the Kid View is rebuilt or the live data briefly flips the active card
 * back and forth. Pure: the caller hands in a tiny key/value store.
 */
export type AnnounceStore = {
  get(key: string): string | null;
  set(key: string, value: string): void;
};

export const ANNOUNCE_STORE_KEY = "elija.voice.announced";
/** Older claims are dropped; a day never lasts longer than this. */
export const ANNOUNCE_KEEP_MS = 36 * 60 * 60_000;

export function nowAnnounceKey(dayKey: string, itemId: string): string {
  return `now:${dayKey}:${itemId}`;
}

function read(store: AnnounceStore): Record<string, number> {
  try {
    const raw = store.get(ANNOUNCE_STORE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    return parsed && typeof parsed === "object" ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

/** True the first time a key is claimed; false for every repeat. */
export function claimAnnouncement(store: AnnounceStore, key: string, nowMs: number): boolean {
  const seen = read(store);
  if (key in seen && nowMs - seen[key]! < ANNOUNCE_KEEP_MS) return false;
  const next: Record<string, number> = {};
  for (const [k, at] of Object.entries(seen)) if (nowMs - at < ANNOUNCE_KEEP_MS) next[k] = at;
  next[key] = nowMs;
  try {
    store.set(ANNOUNCE_STORE_KEY, JSON.stringify(next));
  } catch {
    /* storage full: the claim still counts for this call */
  }
  return true;
}

/** Activity identity: linked activity, else the normalised name. */
export function nowActivityKey(activity: string | null | undefined): string | null {
  const norm = (activity ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return norm || null;
}

/**
 * Was the switch to `next` only a flip between identical open copies?
 * True when the previous active card is still open and shows the same
 * activity — then nothing new "came up" and the bear stays silent.
 */
export function isSameCardFlip(input: {
  prev: { id: string; activity: string | null | undefined } | null;
  next: { id: string; activity: string | null | undefined };
  prevStillOpen: boolean;
}): boolean {
  const { prev, next, prevStillOpen } = input;
  if (!prev || prev.id === next.id) return false;
  const a = nowActivityKey(prev.activity);
  return prevStillOpen && a !== null && a === nowActivityKey(next.activity);
}

/**
 * The one gate for "Jetzt X": once per card and day. No time cooldown —
 * whatever comes up in the plan is always announced.
 */
export function claimNowLine(
  store: AnnounceStore,
  input: { dayKey: string; itemId: string },
  nowMs: number,
): boolean {
  return claimAnnouncement(store, nowAnnounceKey(input.dayKey, input.itemId), nowMs);
}

/**
 * R4 "done before now": when the active card changes without a local child
 * completion (parent ticked it off, live sync), the previous card's "X ist
 * fertig." is said first — but only if it really was completed, never when it
 * was removed or vetoed.
 */
export function shouldAnnounceRemoteDone(input: {
  prevId: string | null;
  nextId: string;
  locallyDoneId: string | null;
  prevCompletedAt: string | null | undefined;
  prevVetoedAt?: string | null;
}): boolean {
  if (!input.prevId || input.prevId === input.nextId) return false;
  if (input.prevId === input.locallyDoneId) return false;
  return Boolean(input.prevCompletedAt) && !input.prevVetoedAt;
}
