import { describe, expect, it } from "vitest";

import {
  CHILD_VOICE_MIN_SECONDS,
  CHILD_VOICE_RECOMMENDED_SECONDS,
  afterDelete,
  afterMaterialChange,
  afterRerecord,
  canGenerate,
  canRecord,
  canVoiceover,
  collectedSeconds,
  currentStep,
  hasEnoughMaterial,
  hasPlentyMaterial,
  hasRecommendedMaterial,
  stepIndex,
  type ChildVoiceSample,
  type ChildVoiceStatus,
} from "./childVoiceFlow";
import { childVoiceCloneFish, childVoicePackFish, childVoicePreviewFish } from "./childVoicePricing";

const fresh: ChildVoiceStatus = {
  introSeenAt: null,
  consentAt: null,
  samples: [],
  clonedVoiceId: null,
  mode: "preset",
};

const sample = (seconds: number, i = 0): ChildVoiceSample => ({
  path: `f/s${i}.webm`,
  seconds,
  source: "record",
});

const consented: ChildVoiceStatus = {
  ...fresh,
  introSeenAt: "2026-09-01T09:00:00Z",
  consentAt: "2026-09-01T10:00:00Z",
};

describe("childVoiceFlow", () => {
  it("explains the feature before consent is even asked for", () => {
    expect(currentStep(fresh)).toBe("intro");
    expect(canRecord(fresh)).toBe(false);
    expect(canGenerate(fresh)).toBe(false);
    expect(canVoiceover(fresh)).toBe(false);
  });

  it("asks for consent after the intro, and only then opens recording", () => {
    const seen = { ...fresh, introSeenAt: "2026-09-01T09:00:00Z" };
    expect(currentStep(seen)).toBe("consent");
    expect(canRecord(seen)).toBe(false);
    expect(currentStep(consented)).toBe("collect");
    expect(canRecord(consented)).toBe(true);
  });

  it("counts every snippet together instead of demanding fixed slots", () => {
    const status = { ...consented, samples: [sample(4, 1), sample(3.6, 2), sample(2.9, 3)] };
    expect(collectedSeconds(status)).toBe(10);
    expect(hasEnoughMaterial(status)).toBe(true);
    expect(hasRecommendedMaterial(status)).toBe(false);
    expect(canGenerate(status)).toBe(true);
  });

  it("keeps the door shut below the minimum material", () => {
    const status = { ...consented, samples: [sample(CHILD_VOICE_MIN_SECONDS - 1)] };
    expect(hasEnoughMaterial(status)).toBe(false);
    expect(canGenerate(status)).toBe(false);
    expect(currentStep(status)).toBe("collect");
  });

  it("knows when the material is good and when it is more than enough", () => {
    const good = { ...consented, samples: [sample(CHILD_VOICE_RECOMMENDED_SECONDS)] };
    expect(hasRecommendedMaterial(good)).toBe(true);
    expect(hasPlentyMaterial(good)).toBe(false);
    expect(hasPlentyMaterial({ ...consented, samples: [sample(130)] })).toBe(true);
  });

  it("needs a generated voice before the paid voiceover", () => {
    const ready = { ...consented, samples: [sample(40)], clonedVoiceId: "vx_1" };
    expect(canVoiceover(ready)).toBe(true);
    expect(currentStep(ready)).toBe("voiceover");
    expect(currentStep({ ...ready, mode: "cloned" as const })).toBe("done");
  });

  it("drops the generated voice as soon as the material changes", () => {
    const next = afterMaterialChange({
      ...consented,
      samples: [sample(40), sample(12, 2)],
      clonedVoiceId: "vx_1",
      mode: "cloned",
    });
    expect(next.clonedVoiceId).toBeNull();
    expect(next.mode).toBe("preset");
    expect(next.samples).toHaveLength(2);
    expect(canGenerate(next)).toBe(true);
  });

  it("never throws away the collected material when the voice is regenerated", () => {
    const before: ChildVoiceStatus = {
      ...consented,
      samples: [sample(44, 1), sample(51, 2)],
      clonedVoiceId: "vx_old",
      mode: "cloned",
    };
    const next = afterMaterialChange(before);
    expect(next.samples).toEqual(before.samples);
    expect(next.consentAt).toBe(before.consentAt);
    expect(collectedSeconds(next)).toBe(95);
    expect(canGenerate(next)).toBe(true);
  });

  it("starts over without losing consent", () => {
    const next = afterRerecord({
      ...consented,
      samples: [sample(40)],
      clonedVoiceId: "vx_1",
      mode: "cloned",
    });
    expect(next).toEqual({ ...consented, samples: [], clonedVoiceId: null, mode: "preset" });
    expect(canGenerate(next)).toBe(false);
  });

  it("falls back to a preset voice after deletion, consent and intro included", () => {
    expect(afterDelete()).toEqual(fresh);
  });

  it("numbers the steps for the overlay header", () => {
    expect(stepIndex("intro")).toBe(1);
    expect(stepIndex("consent")).toBe(2);
    expect(stepIndex("collect")).toBe(3);
    expect(stepIndex("generate")).toBe(4);
    expect(stepIndex("voiceover")).toBe(5);
    expect(stepIndex("done")).toBe(5);
  });
});

describe("childVoicePricing", () => {
  it("charges only the voiceover, never consent, cloning or preview", () => {
    expect(childVoiceCloneFish()).toBe(0);
    expect(childVoicePreviewFish()).toBe(0);
    expect(childVoicePackFish()).toBe(15);
  });
});
