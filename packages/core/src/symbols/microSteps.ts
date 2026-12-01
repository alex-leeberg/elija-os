/**
 * microSteps — pure logic for "Spoonfeeding": breaking one activity into a
 * handful of tiny, illustrated steps.
 *
 * First principle: a micro-step is NOT a new kind of data. It is an activity
 * with a parent (`parent_concept_id`), so it inherits image, bear voice, child
 * voice, prompt, energy, veto and the whole editor for free. This module owns
 * only the questions that have one right answer: ordering, "does this activity
 * have steps?", "should they open by themselves?", and progress.
 */

export const MICRO_STEP_MODES = ["off", "on_request", "always"] as const;
export type MicroStepsMode = (typeof MICRO_STEP_MODES)[number];

export function cleanMicroStepsMode(value: unknown): MicroStepsMode {
  return (MICRO_STEP_MODES as readonly unknown[]).includes(value)
    ? (value as MicroStepsMode)
    : "off";
}

/** Calm timers only: 5 seconds to 30 minutes, or none at all. */
export function cleanMicroStepSeconds(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  if (rounded <= 0) return null;
  return Math.min(1800, Math.max(5, rounded));
}

export type StepLike = {
  id: string;
  parentConceptId: string | null;
  stepPosition: number | null;
  label: string;
};

/**
 * Steps of one parent, in the order the child will see them. `step_position`
 * wins; rows without one fall in behind, alphabetically, so a half-migrated or
 * hand-inserted row can never make the order random.
 */
export function orderedMicroSteps<T extends StepLike>(all: readonly T[], parentId: string): T[] {
  return all
    .filter((row) => row.parentConceptId === parentId)
    .slice()
    .sort((a, b) => {
      const ap = a.stepPosition ?? Number.MAX_SAFE_INTEGER;
      const bp = b.stepPosition ?? Number.MAX_SAFE_INTEGER;
      if (ap !== bp) return ap - bp;
      return a.label.localeCompare(b.label);
    });
}

/** Next free slot when the parent adds a step. 1-based, gap-tolerant. */
export function nextStepPosition(existing: readonly StepLike[]): number {
  const max = existing.reduce((acc, row) => Math.max(acc, row.stepPosition ?? 0), 0);
  return max + 1;
}

/** Renumber after a drag or a delete so positions stay 1..n without holes. */
export function renumberSteps<T extends StepLike>(ordered: readonly T[]): T[] {
  return ordered.map((row, index) => ({ ...row, stepPosition: index + 1 }));
}

/** A step is never an activity in its own right — it must never be listed. */
export function isTopLevelConcept(row: { parentConceptId: string | null }): boolean {
  return row.parentConceptId === null;
}

/** How many steps each parent owns — the badge on the activity card. */
export function microStepCountsByParent(
  rows: readonly { parentConceptId: string | null }[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const parent = row.parentConceptId;
    if (!parent) continue;
    counts.set(parent, (counts.get(parent) ?? 0) + 1);
  }
  return counts;
}

export const MICRO_STEP_FILTERS = ["all", "with", "without"] as const;
export type MicroStepFilterKey = (typeof MICRO_STEP_FILTERS)[number];

/** "Show me only the activities that already have steps." */
export function matchesMicroStepFilter(stepCount: number, filter: MicroStepFilterKey): boolean {
  if (filter === "with") return stepCount > 0;
  if (filter === "without") return stepCount <= 0;
  return true;
}


export type StepVisibility =
  /** No steps at all, or the parent switched them off. */
  | "none"
  /** The child decides: a "show me how" button sits on the card. */
  | "on_request"
  /** The steps open together with the activity. */
  | "auto";

/**
 * What the child view does with an activity. `on_request` is the important
 * one: the child asks for help instead of being walked through — the same
 * stance as the veto "X".
 */
export function stepVisibility(input: {
  mode: MicroStepsMode;
  stepCount: number;
}): StepVisibility {
  if (input.stepCount <= 0) return "none";
  if (input.mode === "always") return "auto";
  if (input.mode === "on_request") return "on_request";
  return "none";
}

/** "Schritt 2 von 4" — 1-based for humans, clamped so it can never lie. */
export function stepProgressLabel(index: number, total: number): { current: number; total: number } {
  const safeTotal = Math.max(0, Math.round(total));
  if (safeTotal === 0) return { current: 0, total: 0 };
  const current = Math.min(safeTotal, Math.max(1, Math.round(index) + 1));
  return { current, total: safeTotal };
}

/**
 * Which timer a step runs on. The parent's value is the "general" timer that
 * applies to every step; a step may override it with its own. `null` on the
 * step means "use the general one" — that is why the override is stored on the
 * very same column (`micro_step_seconds`) as the parent's general timer: one
 * meaning per row, no second column that can contradict the first.
 */
export function resolveStepSeconds(input: {
  parentSeconds: number | null | undefined;
  stepSeconds: number | null | undefined;
}): { seconds: number | null; source: "step" | "parent" | "none" } {
  const own = cleanMicroStepSeconds(input.stepSeconds);
  if (own !== null) return { seconds: own, source: "step" };
  const general = cleanMicroStepSeconds(input.parentSeconds);
  if (general !== null) return { seconds: general, source: "parent" };
  return { seconds: null, source: "none" };
}

/**
 * Hands-off: when the step's own bar runs full, the view turns the page by
 * itself. Without a timer there is nothing to wait for, so hands-off stays
 * silent rather than guessing — an unpredictable jump would be worse than no
 * jump at all.
 */
export function handsOffAdvance(input: {
  handsOff: boolean;
  seconds: number | null;
  elapsed: number;
}): boolean {
  if (!input.handsOff) return false;
  if (input.seconds === null || input.seconds <= 0) return false;
  return input.elapsed >= input.seconds;
}

/**
 * Hands-off is a promise the parent can only keep with a timer. The editor
 * says so instead of letting it look armed.
 */
export function handsOffIsArmed(input: {
  handsOff: boolean;
  parentSeconds: number | null | undefined;
  stepSecondsList: readonly (number | null | undefined)[];
}): boolean {
  if (!input.handsOff) return false;
  if (cleanMicroStepSeconds(input.parentSeconds) !== null) return true;
  return input.stepSecondsList.every(
    (value) => cleanMicroStepSeconds(value) !== null,
  ) && input.stepSecondsList.length > 0;
}

/**
 * Advancing a step. Completing the LAST step completes the activity itself —
 * the child taps one checkmark, not two.
 */
export function advanceStep(input: {
  index: number;
  total: number;
}): { nextIndex: number; done: boolean } {
  const total = Math.max(0, Math.round(input.total));
  const next = Math.round(input.index) + 1;
  if (total === 0 || next >= total) return { nextIndex: Math.max(0, total - 1), done: true };
  return { nextIndex: next, done: false };
}
