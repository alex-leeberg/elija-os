/**
 * guidedCreate — the step machine behind the guided "new activity" overlay.
 *
 * One question per screen. Pure so the order, the founder-only step and the
 * draft round-trip are testable without React.
 */
export const GUIDED_STEPS = [
  "name",
  "founder",
  "categories",
  "describe",
  "picture",
  "feel",
  "choice",
  "done",
] as const;

export type GuidedStep = (typeof GUIDED_STEPS)[number];

/** Steps this viewer walks through. Only the founder ever sees `founder`. */
export function guidedStepsFor(isFounder: boolean): GuidedStep[] {
  return GUIDED_STEPS.filter((step) => step !== "founder" || isFounder);
}

export type GuidedProgress = { label: string; activityPrompt: string };

/** May the parent move on from this step? Only the name is mandatory. */
export function canAdvance(step: GuidedStep, form: GuidedProgress): boolean {
  if (step === "name") return form.label.trim().length > 0;
  return step !== "done";
}

export function nextStep(steps: GuidedStep[], current: GuidedStep): GuidedStep {
  const i = steps.indexOf(current);
  return steps[Math.min(steps.length - 1, Math.max(0, i + 1))];
}

export function prevStep(steps: GuidedStep[], current: GuidedStep): GuidedStep {
  const i = steps.indexOf(current);
  return steps[Math.max(0, i - 1)];
}

/** 0..1 progress for the thin bar at the top. */
export function guidedProgress(steps: GuidedStep[], current: GuidedStep): number {
  const i = steps.indexOf(current);
  if (i < 0 || steps.length < 2) return 0;
  return i / (steps.length - 1);
}

/* -------------------------------------------------------------------------- */
/* Draft — kept per family and device when the overlay is closed early.        */
/* -------------------------------------------------------------------------- */

export const GUIDED_DRAFT_VERSION = 1;

export type GuidedDraft = {
  v: number;
  step: GuidedStep;
  form: Record<string, unknown>;
  savedAt: number;
};

export function guidedDraftKey(familyId: string | null | undefined): string {
  return `elija.guidedActivityDraft.v${GUIDED_DRAFT_VERSION}.${familyId ?? "anon"}`;
}

/** Drafts older than a week are noise, not work in progress. */
export const GUIDED_DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function serializeGuidedDraft(step: GuidedStep, form: Record<string, unknown>, now: number): string {
  const draft: GuidedDraft = { v: GUIDED_DRAFT_VERSION, step, form, savedAt: now };
  return JSON.stringify(draft);
}

export function parseGuidedDraft(raw: string | null | undefined, now: number): GuidedDraft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<GuidedDraft>;
    if (value.v !== GUIDED_DRAFT_VERSION) return null;
    if (!value.form || typeof value.form !== "object") return null;
    if (typeof value.savedAt !== "number" || now - value.savedAt > GUIDED_DRAFT_MAX_AGE_MS) return null;
    const step = (GUIDED_STEPS as readonly string[]).includes(value.step as string)
      ? (value.step as GuidedStep)
      : "name";
    const label = typeof value.form.label === "string" ? value.form.label.trim() : "";
    if (!label) return null;
    return { v: GUIDED_DRAFT_VERSION, step, form: value.form, savedAt: value.savedAt };
  } catch {
    return null;
  }
}

/** A resumed draft never lands on steps that need a saved activity. */
export function resumeStep(step: GuidedStep): GuidedStep {
  return step === "picture" || step === "done" ? "describe" : step;
}
