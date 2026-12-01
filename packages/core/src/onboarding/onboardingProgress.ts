/**
 * Progress maths and resume logic for the guided setup.
 *
 * The reached step lives in the DATABASE, not in the browser: a buyer who
 * starts on the phone and continues on the iPad must land on the same step.
 * This module derives "where am I" from the persisted record alone.
 */
import {
  ONBOARDING_STEPS,
  ONBOARDING_STEP_COUNT,
  isOnboardingStep,
  onboardingStep,
  stepIndex,
  type OnboardingStepId,
} from "./onboardingSteps";

export type OnboardingRecord = {
  currentStep?: string | null;
  completedSteps?: readonly string[] | null;
  skippedSteps?: readonly string[] | null;
  completedAt?: string | null;
};

export type OnboardingProgress = {
  step: OnboardingStepId;
  index: number;
  total: number;
  /** 0…100, rounded — what the progress bar renders. */
  percent: number;
  isComplete: boolean;
  completed: OnboardingStepId[];
  skipped: OnboardingStepId[];
};

function cleanSteps(raw: readonly string[] | null | undefined): OnboardingStepId[] {
  const seen = new Set<OnboardingStepId>();
  for (const value of raw ?? []) if (isOnboardingStep(value)) seen.add(value);
  return ONBOARDING_STEPS.filter((id) => seen.has(id));
}

/**
 * The step to show right now. A stored `current_step` wins (that is the resume
 * anchor); otherwise the first step that is neither done nor postponed.
 */
export function resolveCurrentStep(record: OnboardingRecord): OnboardingStepId {
  if (record.completedAt) return "done";
  if (isOnboardingStep(record.currentStep)) return record.currentStep;
  const settled = new Set<string>([
    ...cleanSteps(record.completedSteps),
    ...cleanSteps(record.skippedSteps),
  ]);
  return ONBOARDING_STEPS.find((id) => !settled.has(id)) ?? "done";
}

export function onboardingProgress(record: OnboardingRecord): OnboardingProgress {
  const step = resolveCurrentStep(record);
  const completed = cleanSteps(record.completedSteps);
  const skipped = cleanSteps(record.skippedSteps);
  const settled = new Set<OnboardingStepId>([...completed, ...skipped]);
  const isComplete = Boolean(record.completedAt);
  const done = isComplete ? ONBOARDING_STEP_COUNT : settled.size;
  return {
    step,
    index: stepIndex(step),
    total: ONBOARDING_STEP_COUNT,
    percent: Math.round((Math.min(done, ONBOARDING_STEP_COUNT) / ONBOARDING_STEP_COUNT) * 100),
    isComplete,
    completed,
    skipped,
  };
}

/**
 * May the buyer leave this step? Required steps need their payload to be valid;
 * `later` is only honoured for optional steps.
 */
export function canLeaveStep(
  step: OnboardingStepId,
  input: { valid: boolean; later?: boolean },
): boolean {
  if (input.valid) return true;
  return Boolean(input.later) && onboardingStep(step).optional;
}
