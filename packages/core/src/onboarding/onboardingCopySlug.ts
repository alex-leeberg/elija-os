/**
 * onboardingCopySlug — which CMS row carries the copy of a funnel screen.
 *
 * The guided setup used to be i18n-only, which meant the founder could not fix
 * a sentence without a deploy. Every funnel screen now names a CMS page; a
 * missing row is a normal empty state and the i18n string keeps rendering.
 */
import { ONBOARDING_STEPS, type OnboardingStepId } from "./onboardingSteps";

/** Screens that are not steps but still carry copy. */
export type OnboardingCopyScreen = OnboardingStepId | "parked" | "confirming";

export const ONBOARDING_COPY_SCREENS: readonly OnboardingCopyScreen[] = [
  ...ONBOARDING_STEPS,
  "parked",
  "confirming",
];


/** CMS slug (collection `page`) for a funnel screen. */
export function onboardingCopySlug(screen: OnboardingCopyScreen): string {
  return `onboarding-${screen}`;
}

/** Every onboarding copy slug — used by the seed and by founder tooling. */
export function onboardingCopySlugs(): string[] {
  return ONBOARDING_COPY_SCREENS.map(onboardingCopySlug);
}
