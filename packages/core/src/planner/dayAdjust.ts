/**
 * "Heute anders" — switch the rest of TODAY to another template without
 * touching the past (PO 2026-11-19). Pure + React-free.
 *
 * Rules
 *  - Done, refused, locked, fixed-time and calendar rows always stay.
 *  - Timed rows that already started (start < now) stay.
 *  - Untimed rows follow the queue (the Live "Jetzt" rule): everything up to and
 *    including the running card (active, else first open top-level row) stays;
 *    open untimed rows after it are replaced. Children go with their parent.
 *  - Template: timed top-level steps come in when they start at/after now.
 *    Untimed steps come in after the template step matching the running card
 *    (concept or label); without a match, all untimed steps come in.
 */
export type AdjustDayRow = {
  id: string;
  parentId: string | null;
  startTime: string | null;
  completedAt: string | null;
  vetoedAt: string | null;
  isLocked: boolean;
  startTimeIsFixed: boolean;
  source: string | null;
  position?: number;
  status?: string | null;
  conceptKey?: string | null;
  label?: string | null;
};

export type AdjustTemplateRow = {
  id: string;
  parentId: string | null;
  startTime: string | null;
  conceptKey?: string | null;
  label?: string | null;
};

const toMin = (t: string | null): number | null => {
  const m = t?.slice(0, 5).match(/^(\d{2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

const sameActivity = (a: { conceptKey?: string | null; label?: string | null }, b: { conceptKey?: string | null; label?: string | null }) =>
  (a.conceptKey && b.conceptKey && a.conceptKey === b.conceptKey) ||
  (!!a.label && !!b.label && a.label.trim().toLowerCase() === b.label.trim().toLowerCase());

export function planSwitchFromNow(
  existing: AdjustDayRow[],
  template: AdjustTemplateRow[],
  nowMinutes: number,
): { removeIds: string[]; insertTemplateIds: string[] } {
  const isClosed = (r: AdjustDayRow) => Boolean(r.completedAt || r.vetoedAt);
  const keepForever = (r: AdjustDayRow) =>
    isClosed(r) || r.isLocked || r.startTimeIsFixed || r.source === "calendar";

  // The running card, exactly like the Live anchor: active, else first open top-level row.
  const tops = existing
    .filter((r) => !r.parentId)
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (a.r.position ?? a.i) - (b.r.position ?? b.i))
    .map((x) => x.r);
  const anchor = tops.find((r) => r.status === "active" && !isClosed(r)) ?? tops.find((r) => !isClosed(r)) ?? null;
  const anchorIdx = anchor ? tops.indexOf(anchor) : tops.length;
  const afterAnchor = new Set(tops.slice(anchorIdx + 1).map((r) => r.id));

  const removable = (r: AdjustDayRow) => {
    if (keepForever(r)) return false;
    const s = toMin(r.startTime);
    if (s != null) return s >= nowMinutes;
    return afterAnchor.has(r.id);
  };
  const remove = new Set<string>();
  for (const r of tops) if (removable(r)) remove.add(r.id);
  for (const r of existing) {
    if (!r.parentId) continue;
    // A child goes with its replaced parent unless it is protocol (done/refused).
    if (remove.has(r.parentId) && !isClosed(r)) remove.add(r.id);
  }
  // Never delete a parent that still holds a kept (protocol) child.
  for (const r of existing) {
    if (r.parentId && remove.has(r.parentId) && !remove.has(r.id)) remove.delete(r.parentId);
  }

  const tTops = template.filter((t) => !t.parentId);
  const untimed = tTops.filter((t) => toMin(t.startTime) == null);
  let untimedFrom = 0;
  if (anchor && untimed.length) {
    const hit = untimed.findIndex((t) => sameActivity(t, anchor));
    // The running card stays, so the template continues right after its twin.
    if (hit >= 0) untimedFrom = hit + 1;
  }
  const untimedIn = new Set(untimed.slice(untimedFrom).map((t) => t.id));
  const parents = new Set(
    tTops
      .filter((t) => {
        const s = toMin(t.startTime);
        return s == null ? untimedIn.has(t.id) : s >= nowMinutes;
      })
      .map((t) => t.id),
  );
  const insert = template
    .filter((t) => (t.parentId ? parents.has(t.parentId) : parents.has(t.id)))
    .map((t) => t.id);
  return { removeIds: [...remove], insertTemplateIds: insert };
}
