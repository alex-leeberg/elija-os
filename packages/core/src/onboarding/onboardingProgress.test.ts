import { describe, expect, it } from "vitest";

import { canLeaveStep, onboardingProgress, resolveCurrentStep } from "./onboardingProgress";
import { ONBOARDING_STEP_COUNT } from "./onboardingSteps";

describe("resolveCurrentStep", () => {
  it("starts at the congratulation screen for a fresh record", () => {
    expect(resolveCurrentStep({})).toBe("welcome");
  });

  it("REGRESSION: resuming on a second device lands on the stored step", () => {
    expect(resolveCurrentStep({ currentStep: "bear", completedSteps: ["welcome", "billing"] })).toBe(
      "bear",
    );
  });

  it("derives the first unsettled step when nothing is stored", () => {
    expect(
      resolveCurrentStep({ completedSteps: ["welcome", "billing", "child"] }),
    ).toBe("bear");
  });

  it("treats postponed steps as settled", () => {
    expect(
      resolveCurrentStep({
        completedSteps: ["welcome", "billing", "child", "bear", "rhythm"],
        skippedSteps: ["family"],
      }),
    ).toBe("kidview");
  });

  it("ignores unknown step values", () => {
    expect(resolveCurrentStep({ currentStep: "moon-base" })).toBe("welcome");
  });

  it("a finished record is always on the closing screen", () => {
    expect(resolveCurrentStep({ currentStep: "child", completedAt: "2026-08-27T10:00:00Z" })).toBe(
      "done",
    );
  });
});

describe("onboardingProgress", () => {
  it("reports 0% at the start", () => {
    expect(onboardingProgress({}).percent).toBe(0);
  });

  it("counts completed and skipped steps once each", () => {
    const progress = onboardingProgress({
      currentStep: "kidview",
      completedSteps: ["welcome", "billing", "child", "bear", "rhythm", "welcome"],
      skippedSteps: ["family"],
    });
    expect(progress.completed).toEqual(["welcome", "billing", "child", "bear", "rhythm"]);
    expect(progress.skipped).toEqual(["family"]);
    expect(progress.percent).toBe(Math.round((6 / ONBOARDING_STEP_COUNT) * 100));
    expect(progress.isComplete).toBe(false);
  });

  it("a finished record is 100% complete", () => {
    const progress = onboardingProgress({ completedAt: "2026-08-27T10:00:00Z" });
    expect(progress.percent).toBe(100);
    expect(progress.isComplete).toBe(true);
    expect(progress.step).toBe("done");
  });
});

describe("canLeaveStep", () => {
  it("lets a valid step through", () => {
    expect(canLeaveStep("billing", { valid: true })).toBe(true);
  });

  it("blocks a required step that is not filled in", () => {
    expect(canLeaveStep("billing", { valid: false, later: true })).toBe(false);
    expect(canLeaveStep("child", { valid: false })).toBe(false);
  });

  it("honours 'later' on optional steps", () => {
    expect(canLeaveStep("family", { valid: false, later: true })).toBe(true);
    expect(canLeaveStep("kidview", { valid: false, later: true })).toBe(true);
  });
});
