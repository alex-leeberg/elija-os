import { describe, expect, it } from "vitest";

import {
  canAdvance,
  guidedStepsFor,
  nextStep,
  parseGuidedDraft,
  prevStep,
  resumeStep,
  serializeGuidedDraft,
  GUIDED_DRAFT_MAX_AGE_MS,
} from "./guidedCreate";

describe("guidedStepsFor", () => {
  it("starts with the name and hides founder tools from families", () => {
    const steps = guidedStepsFor(false);
    expect(steps[0]).toBe("name");
    expect(steps).not.toContain("founder");
    expect(steps).toEqual(["name", "categories", "describe", "picture", "feel", "choice", "done"]);
  });

  it("puts the founder step right after the name", () => {
    expect(guidedStepsFor(true).slice(0, 3)).toEqual(["name", "founder", "categories"]);
  });
});

describe("navigation", () => {
  const steps = guidedStepsFor(false);
  it("requires a name before moving on", () => {
    expect(canAdvance("name", { label: "  ", activityPrompt: "" })).toBe(false);
    expect(canAdvance("name", { label: "Zähne", activityPrompt: "" })).toBe(true);
  });
  it("lets categories and description be skipped", () => {
    expect(canAdvance("categories", { label: "x", activityPrompt: "" })).toBe(true);
    expect(canAdvance("describe", { label: "x", activityPrompt: "" })).toBe(true);
  });
  it("clamps at both ends", () => {
    expect(prevStep(steps, "name")).toBe("name");
    expect(nextStep(steps, "done")).toBe("done");
    expect(nextStep(steps, "feel")).toBe("choice");
  });
});

describe("draft", () => {
  it("round-trips", () => {
    const raw = serializeGuidedDraft("feel", { label: "Baden" }, 1000);
    expect(parseGuidedDraft(raw, 2000)?.form.label).toBe("Baden");
    expect(parseGuidedDraft(raw, 2000)?.step).toBe("feel");
  });
  it("drops drafts without a name or older than a week", () => {
    expect(parseGuidedDraft(serializeGuidedDraft("name", { label: "" }, 0), 1)).toBeNull();
    expect(parseGuidedDraft(serializeGuidedDraft("name", { label: "a" }, 0), GUIDED_DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(parseGuidedDraft("{broken", 0)).toBeNull();
  });
  it("never resumes on the picture step (no saved activity yet)", () => {
    expect(resumeStep("picture")).toBe("describe");
    expect(resumeStep("feel")).toBe("feel");
  });
});
