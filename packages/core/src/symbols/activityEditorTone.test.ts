import { describe, expect, it } from "vitest";

import { ACTIVITY_EDITOR_TONE } from "./activityEditorTone";

describe("activity editor color board", () => {
  it("keeps every main and nested editor box assigned", () => {
    expect(Object.keys(ACTIVITY_EDITOR_TONE)).toEqual([
      "identity", "picture", "place", "energy", "duration", "behavior", "autolog",
      "microsteps", "childChoice", "memo", "stepName", "stepTimer", "stepPicture",
    ]);
  });

  it("uses matching picture and timer roles in nested editing", () => {
    expect(ACTIVITY_EDITOR_TONE.stepPicture).toBe(ACTIVITY_EDITOR_TONE.picture);
    expect(ACTIVITY_EDITOR_TONE.stepTimer).toBe(ACTIVITY_EDITOR_TONE.duration);
  });
});