/**
 * The guided post-purchase setup — step definition.
 *
 * First principles: a buyer who lands in an empty app cannot judge whether the
 * purchase worked, and an app without a child name, a bear identity and a day
 * rhythm cannot produce a single useful suggestion. So exactly the data that
 * makes day 1 work is collected here — nothing else. Templates, symbols and
 * content are prepared centrally and are deliberately NOT part of onboarding.
 *
 * Pure module: no React, no Supabase. The order, the required/optional split
 * and the progress maths live here so UI and server can never disagree.
 */

export const ONBOARDING_STEPS = [
  "welcome",
  "billing",
  "child",
  "bear",
  "rhythm",
  "family",
  "kidview",
  "done",
] as const;

export type OnboardingStepId = (typeof ONBOARDING_STEPS)[number];

export type OnboardingStep = {
  id: OnboardingStepId;
  /** Steps the buyer may postpone ("später"). Required steps block progress. */
  optional: boolean;
  /** Informational screens carry no input and never count towards progress. */
  input: boolean;
};

const STEP_TABLE: Record<OnboardingStepId, Omit<OnboardingStep, "id">> = {
  welcome: { optional: true, input: false },
  billing: { optional: false, input: true },
  child: { optional: false, input: true },
  bear: { optional: false, input: true },
  rhythm: { optional: false, input: true },
  family: { optional: true, input: true },
  kidview: { optional: true, input: true },
  done: { optional: true, input: false },
};

export const ONBOARDING_STEP_LIST: OnboardingStep[] = ONBOARDING_STEPS.map((id) => ({
  id,
  ...STEP_TABLE[id],
}));

export function isOnboardingStep(value: unknown): value is OnboardingStepId {
  return typeof value === "string" && (ONBOARDING_STEPS as readonly string[]).includes(value);
}

export function onboardingStep(id: OnboardingStepId): OnboardingStep {
  return { id, ...STEP_TABLE[id] };
}

export function stepIndex(id: OnboardingStepId): number {
  return ONBOARDING_STEPS.indexOf(id);
}

/** Total number of steps the progress bar counts (the welcome screen included). */
export const ONBOARDING_STEP_COUNT = ONBOARDING_STEPS.length;

export function nextStep(id: OnboardingStepId): OnboardingStepId {
  const i = stepIndex(id);
  return ONBOARDING_STEPS[Math.min(i + 1, ONBOARDING_STEPS.length - 1)]!;
}

export function previousStep(id: OnboardingStepId): OnboardingStepId {
  const i = stepIndex(id);
  return ONBOARDING_STEPS[Math.max(i - 1, 0)]!;
}
