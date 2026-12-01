import { describe, expect, it } from "vitest";

import {
  applyPreviewSave,
  completePreview,
  previewOnboardingState,
} from "./onboardingPreview";

describe("previewOnboardingState", () => {
  it("starts a guided review at the welcome letter", () => {
    const state = previewOnboardingState("guided");
    expect(state.mode).toBe("guided");
    expect(state.paid).toBe(true);
    expect(state.progress.step).toBe("welcome");
    expect(state.preview).toBe(true);
  });

  it("can also review the parking spot", () => {
    expect(previewOnboardingState("parked").mode).toBe("parked");
  });
});

describe("applyPreviewSave", () => {
  it("advances without persisting anything", () => {
    const state = applyPreviewSave(previewOnboardingState("guided"), {
      step: "welcome",
      goTo: "billing",
    });
    expect(state.progress.step).toBe("billing");
    expect(state.progress.completed).toContain("welcome");
  });

  it("keeps typed input so back-navigation shows it again", () => {
    const state = applyPreviewSave(previewOnboardingState("guided"), {
      step: "child",
      goTo: "bear",
      child: { displayName: "Elija" },
    });
    expect(state.child?.displayName).toBe("Elija");
  });

  it("marks optional steps as skipped, required ones never", () => {
    const skipped = applyPreviewSave(previewOnboardingState("guided"), {
      step: "family",
      goTo: "kidview",
      later: true,
    });
    expect(skipped.progress.skipped).toContain("family");

    const required = applyPreviewSave(previewOnboardingState("guided"), {
      step: "billing",
      goTo: "child",
      later: true,
      address: {
        name: "A",
        company: null,
        line1: "B 1",
        line2: null,
        postalCode: "10115",
        city: "Berlin",
        country: "DE",
        vatId: null,
      },
    });
    expect(required.progress.skipped).not.toContain("billing");
    expect(required.progress.completed).toContain("billing");
  });

  it("REGRESSION: preview progress climbs to a full bar by the last step", () => {
    let state = previewOnboardingState("guided");
    for (const [step, goTo] of [
      ["welcome", "billing"],
      ["billing", "child"],
      ["child", "bear"],
      ["bear", "rhythm"],
      ["rhythm", "family"],
      ["family", "kidview"],
      ["kidview", "done"],
    ] as const) {
      state = applyPreviewSave(state, { step, goTo });
    }
    expect(state.progress.step).toBe("done");
    expect(state.progress.percent).toBeGreaterThanOrEqual(87);
    expect(completePreview(state).progress.isComplete).toBe(true);
  });
});
