/**
 * routinePropagation — where may an edit to a saved routine land?
 *
 * A saved routine is the master copy. Its instances live in templates and in
 * planned days. Editing the master flows FORWARD only:
 *   - templates: always
 *   - days after today: fully replaced
 *   - today: only steps that have not started yet are replaced
 *   - past days: never (history / long-term memory stays frozen)
 */
export type RoutineInstanceScope =
  | { kind: "template" }
  | { kind: "day"; planDate: string };

export type RoutineTarget = "template" | "future" | "today" | "past";

export function classifyRoutineInstance(
  scope: RoutineInstanceScope,
  todayKey: string,
): RoutineTarget {
  if (scope.kind === "template") return "template";
  if (scope.planDate > todayKey) return "future";
  if (scope.planDate === todayKey) return "today";
  return "past";
}

export type RoutineStep = {
  id: string;
  completed: boolean;
  /** Started = completed, vetoed, or currently running; never rewritten. */
  started: boolean;
};

/**
 * Which existing child rows to retire and how many master steps to append.
 * Today keeps every started step and replaces the rest with the master steps
 * that come after the number of already started steps.
 */
export function planRoutineChildReplace(
  target: RoutineTarget,
  existing: readonly RoutineStep[],
  masterStepCount: number,
  /** Today: the routine is already running (a step started or its start time passed). */
  containerActive = false,
  /**
   * Today: the routine itself is already completed or vetoed. A closed routine
   * is part of the day's protocol — inserting fresh open steps into it would
   * resurrect it as "now" on the Kid View (2026-10-06 incident).
   */
  containerClosed = false,
): { retireIds: string[]; appendFromIndex: number } | null {
  if (target === "past") return null;
  if (target === "today" && containerClosed) return null;
  if (target !== "today") {
    return { retireIds: existing.map((s) => s.id), appendFromIndex: 0 };
  }
  const active = containerActive || existing.some((s) => s.started || s.completed);
  // The first unstarted step of a running routine is the step happening NOW — keep it.
  const hasRunning = existing.some((s) => s.started && !s.completed);
  const runningId = active && !hasRunning ? existing.find((s) => !s.started && !s.completed)?.id : undefined;
  const isKept = (s: RoutineStep) => s.started || s.completed || s.id === runningId;
  const kept = existing.filter(isKept);
  const retire = existing.filter((s) => !isKept(s)).map((s) => s.id);
  return { retireIds: retire, appendFromIndex: Math.min(kept.length, masterStepCount) };
}
