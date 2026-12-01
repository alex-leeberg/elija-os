/**
 * bearPillStore — the "only ONE Bear question on screen" rule.
 *
 * Every surface that wants to show a `<BearQuestionPill>` claims a slot with a
 * priority. Only the highest-priority claim is visible; a lower-priority pill
 * that was already on screen simply stops rendering (its own exit animation
 * fades it out) while the new one animates in. Confirmations outrank
 * suggestions, so "Energie anpassen?" always wins over "Tag entlasten?".
 *
 * Pure module state + listeners, React-free, tested in bearPillStore.test.ts.
 */

/** Higher wins. Keep the ladder short and named. */
export const BEAR_PILL_PRIORITY = {
  /** Bear proposes something on its own (relieve the day, plan the rest). */
  suggestion: 10,
  /** The user just did something that needs confirming — always on top. */
  confirmation: 20,
} as const;

type Claim = { id: string; priority: number; seq: number };

let claims: Claim[] = [];
let seq = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Claim (or re-claim, e.g. after a priority change) the single pill slot. */
export function claimBearPill(id: string, priority: number): void {
  const existing = claims.find((claim) => claim.id === id);
  if (existing && existing.priority === priority) return;
  seq += 1;
  claims = [...claims.filter((claim) => claim.id !== id), { id, priority, seq }];
  emit();
}

/** Give the slot back — always call this when the pill is dismissed. */
export function releaseBearPill(id: string): void {
  if (!claims.some((claim) => claim.id === id)) return;
  claims = claims.filter((claim) => claim.id !== id);
  emit();
}

/** The id allowed to render right now: highest priority, newest claim wins ties. */
export function activeBearPillId(): string | null {
  let best: Claim | null = null;
  for (const claim of claims) {
    if (!best || claim.priority > best.priority || (claim.priority === best.priority && claim.seq > best.seq)) {
      best = claim;
    }
  }
  return best?.id ?? null;
}

export function subscribeBearPills(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test-only reset so suites cannot leak claims into each other. */
export function resetBearPills(): void {
  claims = [];
  seq = 0;
  emit();
}
