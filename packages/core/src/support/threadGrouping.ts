/**
 * threadGrouping — groups repeated system alerts (and identical sender+subject
 * threads) into a single stack so alert bursts never flood the inbox or badge.
 */

export type GroupableThread = {
  id: string;
  subject: string;
  fromEmail: string;
  lastMessageAt: string;
};

export type ThreadGroup<T extends GroupableThread> = {
  key: string;
  latest: T;
  threads: T[];
  isStack: boolean;
  isSystem: boolean;
};

const SYSTEM_EMAIL = "system@elija.life";

export function isSystemThread(thread: { fromEmail?: string | null; subject?: string | null }): boolean {
  const email = (thread.fromEmail ?? "").trim().toLowerCase();
  if (email === SYSTEM_EMAIL) return true;
  const subj = (thread.subject ?? "").trim();
  return /^\[system\]/i.test(subj);
}

/** Normalises a subject for grouping (strips Re:/Aw:/Fwd: prefixes and collapses whitespace). */
export function normalizeGroupSubject(subject: string): string {
  return subject
    .replace(/^(?:(?:re|aw|fw|fwd)\s*:\s*)+/i, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Deterministic stack key for a thread.
 * - System alerts group by normalized subject so identical alerts always stack.
 * - Non-system threads group by sender + normalized subject (only when subject is non-empty).
 */
export function threadGroupKey(thread: { fromEmail?: string | null; subject?: string | null; id?: string }): string {
  const normSubj = normalizeGroupSubject(thread.subject ?? "");
  if (isSystemThread(thread)) {
    return `sys:${normSubj || thread.id || "alert"}`;
  }
  const email = (thread.fromEmail ?? "").trim().toLowerCase();
  if (email && normSubj) {
    return `mail:${email}::${normSubj}`;
  }
  return `single:${thread.id ?? Math.random().toString(36).slice(2)}`;
}

/**
 * Groups threads into stacks, preserving newest-first ordering both within
 * each stack and across stacks.
 */
export function groupSupportThreads<T extends GroupableThread>(threads: readonly T[]): ThreadGroup<T>[] {
  const sorted = [...threads].sort(
    (a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt),
  );
  const map = new Map<string, T[]>();
  for (const t of sorted) {
    const key = threadGroupKey(t);
    const bucket = map.get(key);
    if (bucket) bucket.push(t);
    else map.set(key, [t]);
  }
  const groups: ThreadGroup<T>[] = [];
  for (const [key, list] of map.entries()) {
    const latest = list[0];
    if (!latest) continue;
    groups.push({
      key,
      latest,
      threads: list,
      isStack: list.length > 1,
      isSystem: isSystemThread(latest),
    });
  }
  return groups;
}