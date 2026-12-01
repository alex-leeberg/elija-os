/**
 * unreadThreads — the founder's blue dot. A thread counts as unread when it
 * is live (not spam, not closed, not deleted) and its newest inbound message
 * arrived after the founder last opened it. Threads that belong to the same
 * stack (e.g. repeated system alerts) contribute at most +1 to the badge.
 */
import { threadGroupKey } from "./threadGrouping";

export type UnreadCandidate = {
  id?: string;
  subject?: string;
  fromEmail?: string;
  isSpam: boolean;
  status: "open" | "pending" | "closed";
  deleted: boolean;
  lastInboundAt: string | null;
  founderSeenAt: string | null;
};

export function isThreadUnread(thread: UnreadCandidate): boolean {
  if (thread.isSpam || thread.deleted || thread.status === "closed") return false;
  if (!thread.lastInboundAt) return false;
  if (!thread.founderSeenAt) return true;
  return Date.parse(thread.lastInboundAt) > Date.parse(thread.founderSeenAt);
}

export function countUnreadThreads(threads: readonly UnreadCandidate[]): number {
  const unread = threads.filter(isThreadUnread);
  const seenGroups = new Set<string>();
  let count = 0;
  for (let i = 0; i < unread.length; i++) {
    const t = unread[i];
    if (!t) continue;
    if (t.subject !== undefined || t.fromEmail !== undefined) {
      const key = threadGroupKey({ id: t.id ?? String(i), subject: t.subject ?? "", fromEmail: t.fromEmail ?? "" });
      if (seenGroups.has(key)) continue;
      seenGroups.add(key);
    }
    count += 1;
  }
  return count;
}

/** Badge text: never more than two characters wide. */
export function unreadBadgeLabel(count: number): string | null {
  if (count <= 0) return null;
  return count > 9 ? "9+" : String(count);
}
