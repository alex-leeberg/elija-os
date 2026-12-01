/**
 * Read-only emergency copy of today's live state for the Kid View.
 *
 * Written after every successful live refresh, read only when the device
 * boots or reloads without network. It is never written back to the server,
 * never merged and never replayed — there is no outbox. A copy belongs to one
 * signed-in user and one Elija day; anything else is ignored.
 */
import type { PlannerQueueItem } from "@/types/elija";
import type { LiveAdminConcept, LiveAvailableTag, LiveKidViewSettings, LiveMatrixAsset } from "@/lib/live/liveStateContext";

const KEY = "elija.offline.plan.v1";

export type PlanSnapshot = {
  userId: string;
  dayKey: string;
  savedAt: number;
  familyId: string;
  liveDayKey: string | null;
  queue: PlannerQueueItem[];
  matrixAssets: LiveMatrixAsset[] | null;
  activeSymbolSetId: string | null;
  concepts: LiveAdminConcept[] | null;
  availableTags: LiveAvailableTag[] | null;
  kidViewSettings: LiveKidViewSettings | null;
};

export function writePlanSnapshot(s: PlanSnapshot): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; }
}

export function readPlanSnapshot(userId: string, dayKey: string): PlanSnapshot | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as PlanSnapshot;
    return s.userId === userId && s.dayKey === dayKey && Array.isArray(s.queue) ? s : null;
  } catch { return null; }
}

export function clearPlanSnapshot() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
