/**
 * Offline check-off memory for the Kid View.
 *
 * Only one thing is remembered: "this card id was finished on this day".
 * No plan edits, no merges — the planner outbox of old stays dead. On
 * reconnect each id is sent once through the normal completion call with its
 * own idempotency key; the server stays the authority.
 */
const KEY = "elija.offline.completions.v1";

export type PendingCompletion = { itemId: string; dayKey: string; key: string; at: number };

export function parseOutbox(raw: string | null): PendingCompletion[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list.filter(
      (e): e is PendingCompletion =>
        !!e && typeof e.itemId === "string" && typeof e.dayKey === "string" && typeof e.key === "string",
    );
  } catch {
    return [];
  }
}

/** Adds an id once; entries of other days are dropped (they can never apply). */
export function addToOutbox(list: readonly PendingCompletion[], entry: PendingCompletion): PendingCompletion[] {
  const kept = list.filter((e) => e.dayKey === entry.dayKey && e.itemId !== entry.itemId);
  return [...kept, entry];
}

export function removeFromOutbox(list: readonly PendingCompletion[], itemId: string): PendingCompletion[] {
  return list.filter((e) => e.itemId !== itemId);
}

export function idsForDay(list: readonly PendingCompletion[], dayKey: string): string[] {
  return list.filter((e) => e.dayKey === dayKey).map((e) => e.itemId);
}

/** A failure counts as "offline" when the device says so or the request never reached a server. */
export function isNetworkFailure(err: unknown, online: boolean): boolean {
  if (!online) return true;
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? "");
  return /failed to fetch|networkerror|network request failed|load failed|no-session|timeout|aborted/i.test(msg);
}

export function readOutbox(): PendingCompletion[] {
  try { return parseOutbox(localStorage.getItem(KEY)); } catch { return []; }
}
export function writeOutbox(list: readonly PendingCompletion[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignore */ }
}
export function enqueueCompletion(entry: PendingCompletion) { writeOutbox(addToOutbox(readOutbox(), entry)); }
export function dequeueCompletion(itemId: string) { writeOutbox(removeFromOutbox(readOutbox(), itemId)); }
