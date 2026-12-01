import { describe, expect, it } from "vitest";

import { isActivityImagePromptReady } from "./activityImageDraft";

describe("activity image draft", () => {
  it("keeps image actions hidden for an empty or vague prompt", () => {
    expect(isActivityImagePromptReady("")).toBe(false);
    expect(isActivityImagePromptReady("Bild")).toBe(false);
    expect(isActivityImagePromptReady("image photo")).toBe(false);
  });

  it("accepts short and detailed German subject-action descriptions", () => {
    expect(isActivityImagePromptReady("Kind malt")).toBe(true);
    expect(isActivityImagePromptReady("Kind malt Regenbogen")).toBe(true);
  });

  it("accepts a concise English subject-action description", () => {
    expect(isActivityImagePromptReady("Child brushing")).toBe(true);
  });
});