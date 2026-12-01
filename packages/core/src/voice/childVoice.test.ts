import { describe, expect, it } from "vitest";
import { childVoiceFor } from "./childVoice";

const preset = { mode: "preset" as const, clonedVoiceId: null, presetVoiceId: "lily" };
describe("childVoiceFor", () => {
  it("German without own voice uses the preset", () => expect(childVoiceFor("de", preset)).toBe("lily"));
  it("English without own voice has no recorded voice", () => expect(childVoiceFor("en", preset)).toBeNull());
  it("English with own voice uses the child's voice", () =>
    expect(childVoiceFor("en", { mode: "cloned", clonedVoiceId: "own", presetVoiceId: "lily" })).toBe("own"));
  it("German with own voice active uses the child's voice", () =>
    expect(childVoiceFor("de", { mode: "cloned", clonedVoiceId: "own", presetVoiceId: "lily" })).toBe("own"));
  it("English uses an existing own voice even if German stays on a preset", () =>
    expect(childVoiceFor("en", { mode: "preset", clonedVoiceId: "own", presetVoiceId: "lily" })).toBe("own"));
});
