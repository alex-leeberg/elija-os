/**
 * dayRevisionBus — one heartbeat for every reader of today's day flow.
 *
 * The parent view and the Kid View are two projections of the SAME canonical
 * day. Each of them fetches on its own (different payload shapes), which used
 * to mean: if one realtime channel hiccupped, the two screens drifted apart
 * until someone reloaded.
 *
 * The bus fixes that without merging the two data pipelines:
 *   - every reader publishes the stamp (day id + `flow_revision`) it applied,
 *   - every reader subscribes and refetches as soon as ANOTHER reader saw a
 *     newer stamp than its own.
 *
 * The arbiter is the PAIR, not the counter: the demo rebuild replaces the day
 * row and its revision restarts at 1, so a revision-only bus went silent
 * exactly when the day had been thrown away (see `dayLineage`).
 *
 * Pure module state, no React; safe to import from anywhere on the client.
 */
import { shouldApplyDayStamp, type DayStamp } from "@elija-os/core/live/dayLineage";

type Listener = (stamp: DayStamp) => void;

const latest = new Map<string, DayStamp>();
const listeners = new Map<string, Set<Listener>>();

/** Stamp any reader in this tab last saw for the family. */
export function latestKnownStamp(familyId: string | null | undefined): DayStamp | null {
  if (!familyId) return null;
  return latest.get(familyId) ?? null;
}

/** Highest revision any reader in this tab has seen for the family. */
export function latestKnownRevision(familyId: string | null | undefined): number {
  return latestKnownStamp(familyId)?.revision ?? 0;
}

/**
 * Announce the stamp a reader just applied. Listeners are only woken when the
 * stamp actually moved on (newer revision, or a rebuilt day), so this is safe
 * to call on every refresh.
 */
export function publishDayStamp(
  familyId: string | null | undefined,
  stamp: DayStamp,
): void {
  if (!familyId || !Number.isFinite(stamp.revision) || stamp.revision <= 0) return;
  const known = latest.get(familyId) ?? null;
  if (known && known.dayId === stamp.dayId && stamp.revision <= known.revision) return;
  latest.set(familyId, stamp);
  for (const listener of listeners.get(familyId) ?? []) {
    try {
      listener(stamp);
    } catch (err) {
      console.error("[dayRevisionBus] listener failed", err);
    }
  }
}

/** Subscribe to newer stamps. Returns the unsubscribe function. */
export function subscribeDayStamp(
  familyId: string | null | undefined,
  listener: Listener,
): () => void {
  if (!familyId) return () => {};
  const set = listeners.get(familyId) ?? new Set<Listener>();
  set.add(listener);
  listeners.set(familyId, set);
  return () => {
    set.delete(listener);
    if (set.size === 0) listeners.delete(familyId);
  };
}

/** True when the bus already knows a stamp this reader has not applied yet. */
export function busHasNewerStamp(
  familyId: string | null | undefined,
  applied: DayStamp | null,
): boolean {
  const known = latestKnownStamp(familyId);
  if (!known) return false;
  if (!applied) return true;
  if (known.dayId !== applied.dayId) return true;
  return known.revision > applied.revision;
}

export { shouldApplyDayStamp };
export type { DayStamp };

/** Test helper — drops all bus state. */
export function resetDayRevisionBus(): void {
  latest.clear();
  listeners.clear();
}
