/**
 * Which planned days a template auto-update may rebuild, and when the bear
 * note shows on a day. Rule (PO 2026-11-18): a day the parent never touched
 * follows the updated template at once (also already prepared days and the
 * live day); a day the parent edited stays exactly as prepared.
 */
export type DayRowTouchInput = {
  source: string | null;
  is_deleted: boolean | null;
  deletion_reason?: string | null;
  completed_at?: string | null;
  child_vetoed_at?: string | null;
};

/** Deletions done by the system, never a parent's decision. */
const SYSTEM_DELETIONS = new Set(["clear_day", "clear_day_purge", "template_auto_update", "routine_master_update"]);
const UNTOUCHED_SOURCES = new Set(["template", "calendar"]);

export function isDayUntouchedByParent(rows: DayRowTouchInput[]): boolean {
  for (const r of rows) {
    if (r.is_deleted) {
      const reason = r.deletion_reason ?? "";
      if (!SYSTEM_DELETIONS.has(reason) && !reason.startsWith("purge:")) return false;
      continue;
    }
    if (r.completed_at || r.child_vetoed_at) return false;
    if (!UNTOUCHED_SOURCES.has(r.source ?? "")) return false;
  }
  return true;
}

export type DayAutoUpdateMark = { ids: string[]; ackedInPlanAt: string | null };

export function readDayAutoUpdateMark(metadata: unknown): DayAutoUpdateMark | null {
  const m = (metadata as { template_auto_update?: { ids?: unknown; acked_in_plan_at?: unknown } } | null)?.template_auto_update;
  if (!m || !Array.isArray(m.ids) || !m.ids.length) return null;
  return { ids: m.ids.filter((x): x is string => typeof x === "string"), ackedInPlanAt: typeof m.acked_in_plan_at === "string" ? m.acked_in_plan_at : null };
}

/**
 * Plan view: the note shows until the parent opens or closes it there.
 * Live view: shows the whole day (never vanishes on "seen"), unless the parent
 * already took note of it in the plan view for this same day.
 */
export function showDayAutoUpdateBubble(mark: DayAutoUpdateMark | null, placement: "live" | "plan"): boolean {
  if (!mark) return false;
  return !mark.ackedInPlanAt;
}

/**
 * What the bear says about one day's template (PO 2026-11-19: "always a
 * status in Live, and only ever about THIS day").
 * - updated: an applied change rebuilt this day and the plan view has not taken note yet
 * - proposal: an open suggestion for this day's template
 * - Live only: updatedSeen (already taken note in the plan), reverted, off,
 *   noTemplate, learning (too few days of this kind yet), stable (checked, no new pattern)
 * Plan days stay quiet unless something concerns them.
 */
export type DayUpdateStatusKind =
  | "updated"
  | "proposal"
  | "updatedSeen"
  | "recent"
  | "reverted"
  | "off"
  | "noTemplate"
  | "learning"
  | "stable";

export type DayUpdateEntryInput = { id: string; status: string; seenAt: string | null; templateId: string; createdAt?: string };

export function resolveDayUpdateStatus<T extends DayUpdateEntryInput>(input: {
  placement: "live" | "plan";
  entries: readonly T[];
  mark: DayAutoUpdateMark | null;
  templateId: string | null;
  mode: string;
  daysSeen: number;
  minDays: number;
  /** ISO time: applied changes of this template since then count as "recently adjusted". */
  recentSince?: string | null;
}): { kind: DayUpdateStatusKind; entries: T[]; unmarked?: boolean } | null {
  const { placement, entries, mark, templateId } = input;
  // A mark can outlive a day-type switch: only this day's template counts.
  const ofThisDay = (e: T) => !templateId || e.templateId === templateId;
  const marked = mark ? entries.filter((e) => mark.ids.includes(e.id) && ofThisDay(e)) : [];
  const applied = marked.filter((e) => e.status === "applied");
  const proposals = templateId
    ? entries.filter((e) => e.status === "proposed" && e.templateId === templateId && (placement === "live" || !e.seenAt))
    : [];
  if (applied.length && showDayAutoUpdateBubble(mark, placement)) return { kind: "updated", entries: [...applied, ...proposals] };
  // A day prepared AFTER the update carries no mark but already follows the
  // changed template: say so once, until the parent has seen that change.
  const unmarkedNews =
    !mark && templateId ? entries.filter((e) => e.status === "applied" && e.templateId === templateId && !e.seenAt) : [];
  if (unmarkedNews.length) return { kind: "updated", entries: [...unmarkedNews, ...proposals], unmarked: true };
  if (proposals.length) return { kind: "proposal", entries: proposals };
  if (placement === "plan") return null;
  if (applied.length) return { kind: "updatedSeen", entries: applied };
  const reverted = marked.filter((e) => e.status === "reverted");
  if (reverted.length) return { kind: "reverted", entries: reverted };
  if (input.mode === "off") return { kind: "off", entries: [] };
  if (!templateId) return { kind: "noTemplate", entries: [] };
  // Never claim "nothing changed" right after the bear did change this template.
  const recent = input.recentSince
    ? entries
        .filter((e) => e.status === "applied" && e.templateId === templateId && (e.createdAt ?? "") >= input.recentSince!)
        .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
    : [];
  if (recent.length) return { kind: "recent", entries: recent };
  if (input.daysSeen < input.minDays) return { kind: "learning", entries: [] };
  return { kind: "stable", entries: [] };
}

export function autoUpdateTimelinePlacement(mode: string, isToday: boolean): "plan" | "live" | null {
  if (mode === "plan") return "plan";
  return mode === "live" && isToday ? "live" : null;
}

export function mergeDayAutoUpdateMark(metadata: unknown, entryId: string, acknowledgedAt: string | null = null): Record<string, unknown> {
  const base = (metadata && typeof metadata === "object" ? { ...(metadata as Record<string, unknown>) } : {}) as Record<string, unknown>;
  const prev = readDayAutoUpdateMark(base);
  base.template_auto_update = { ids: [...new Set([...(prev?.ids ?? []), entryId])], acked_in_plan_at: acknowledgedAt };
  return base;
}
