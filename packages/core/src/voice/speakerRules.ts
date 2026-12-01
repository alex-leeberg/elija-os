/**
 * Speaker queue rules (R1–R3) — pure decisions, shared by the queue and tests.
 * Activities may repeat; these rules only touch sentences that are still WAITING,
 * never a cooldown over cards that were already spoken.
 */
export const MAX_PENDING_CHILD = 3;
export const PANIC_TAPS = 5; // more than 4 taps …
export const PANIC_WINDOW_MS = 5_000; // … within 5 seconds

export type RuleJob = { kind: "parent_audio" | "bear" | "talker"; sender?: string; dedupeKey?: string | null; protected?: boolean };

/** Only child taps are droppable; parent audio and plan done/now lines never are. */
export function isDroppable(job: RuleJob): boolean {
  if (job.protected) return false;
  return job.sender === "child" || job.kind === "talker";
}

export type AdmitDecision =
  | { action: "coalesce" } // R1: same sentence already waiting
  | { action: "admit"; drop: number[]; code: "queue_full" | "panic_trimmed" | null };

/**
 * pending = jobs still waiting (not the one playing), oldest first.
 * tapTimes = recent child-tap timestamps INCLUDING this one.
 */
export function admitJob(job: RuleJob, pending: RuleJob[], tapTimes: number[], now: number): AdmitDecision {
  if (job.dedupeKey && pending.some((p) => p.dedupeKey === job.dedupeKey)) return { action: "coalesce" };
  const droppable = pending.map((p, i) => (isDroppable(p) ? i : -1)).filter((i) => i >= 0);
  if (isDroppable(job)) {
    const recent = tapTimes.filter((t) => now - t <= PANIC_WINDOW_MS).length;
    if (recent >= PANIC_TAPS && droppable.length) return { action: "admit", drop: droppable, code: "panic_trimmed" };
    const over = droppable.length + 1 - MAX_PENDING_CHILD;
    if (over > 0) return { action: "admit", drop: droppable.slice(0, over), code: "queue_full" };
  }
  return { action: "admit", drop: [], code: null };
}

/**
 * R0: a repeated tap on the sentence that is PLAYING right now is ignored —
 * the sentence finishes once instead of being cut off mid-word. A different
 * sentence still interrupts (the child corrects themself).
 */
export function isRepeatOfPlaying(job: RuleJob, playingDedupeKey: string | null | undefined): boolean {
  return Boolean(!job.protected && job.dedupeKey && playingDedupeKey && job.dedupeKey === playingDedupeKey);
}
