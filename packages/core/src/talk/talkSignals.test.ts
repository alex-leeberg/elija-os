import { describe, expect, it } from "vitest";

import { talkSignalFor } from "./talkSignals";

describe("talk signals", () => {
  it("marks explicit help and leave requests urgent", () => {
    expect(talkSignalFor("wrong.help", "wrong").urgency).toBe("urgent");
    expect(talkSignalFor("wrong.leave", "wrong").urgency).toBe("urgent");
  });

  it("offers a suggestion without mutating energy", () => {
    expect(talkSignalFor("body.break", "body").energyHint).toEqual({
      delta: -18,
      reasonKey: "talk.energyHint.rest",
    });
    expect(talkSignalFor("feeling.happy", "feeling").energyHint).toEqual({
      delta: 9,
      reasonKey: "talk.energyHint.good",
    });
  });

  it("reads the body, not the mood label: being empty COSTS energy", () => {
    expect(talkSignalFor("feeling.empty", "feeling").energyHint?.delta).toBe(-18);
    expect(talkSignalFor("body.tired", "body").energyHint?.delta).toBe(-18);
  });

  it("sentences aimed at the parents book nothing", () => {
    expect(talkSignalFor("repair.other", "repair").energyHint).toBeNull();
  });

  it("keeps ordinary phrases calm", () => {
    expect(talkSignalFor("repair.other", "repair").urgency).toBe("normal");
  });
});