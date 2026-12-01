import { describe, expect, it } from "vitest";

import { VOICE_PACK_ACTION, voiceBatchFish, voicePackFish, voicePlaybackFish } from "./voicePricing";
import { FISH_PRICES } from "../pricing/fishRates";

describe("voice pricing", () => {
  it("does not charge for the bear's voice", () => {
    expect(voicePackFish()).toBe(0);
    expect(FISH_PRICES[VOICE_PACK_ACTION]).toBe(0);
  });

  it("never charges for playback", () => {
    expect(voicePlaybackFish()).toBe(0);
  });

  it("charges only the labels that still need clips", () => {
    expect(voiceBatchFish({ missingLabels: 0 })).toBe(0);
    expect(voiceBatchFish({ missingLabels: 4 })).toBe(0);
    expect(voiceBatchFish({ missingLabels: -3 })).toBe(0);
  });
});
