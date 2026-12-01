import { describe, expect, it } from "vitest";

import { ONBOARDING_STEPS } from "./onboardingSteps";
import {
  ONBOARDING_COPY_SCREENS,
  onboardingCopySlug,
  onboardingCopySlugs,
} from "./onboardingCopySlug";

describe("onboardingCopySlug", () => {
  it("covers every step plus the two non-step screens", () => {
    expect(ONBOARDING_COPY_SCREENS).toHaveLength(ONBOARDING_STEPS.length + 2);
    expect(ONBOARDING_COPY_SCREENS).toContain("parked");
    expect(ONBOARDING_COPY_SCREENS).toContain("confirming");
  });

  it("prefixes the slug so it can never collide with a marketing page", () => {
    expect(onboardingCopySlug("welcome")).toBe("onboarding-welcome");
    expect(onboardingCopySlug("parked")).toBe("onboarding-parked");
  });

  it("lists unique slugs", () => {
    const slugs = onboardingCopySlugs();
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
