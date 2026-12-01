import { describe, expect, it } from "vitest";
import { OPEN_STAGE, deferNow, holdStage, isStageHeld, releaseStage } from "./speechStage";
import { ASK_DELAY_MS, IDLE_SPEECH_STATE, decideSpeech, markSpeaking } from "./speechQueue";

describe("speechStage", () => {
  it("parks the next announcement while the eating question is pending", () => {
    const held = deferNow(holdStage(OPEN_STAGE), "Anziehen");
    expect(isStageHeld(held)).toBe(true);
    expect(releaseStage(held).announce).toEqual({ label: "Anziehen" });
  });

  it("speaks only the newest parked line", () => {
    const held = deferNow(deferNow(holdStage(OPEN_STAGE), "Anziehen"), "Zähne putzen");
    expect(releaseStage(held).announce).toEqual({ label: "Zähne putzen" });
  });

  it("waits until every hold is released", () => {
    const held = deferNow(holdStage(holdStage(OPEN_STAGE)), "Anziehen");
    const first = releaseStage(held);
    expect(first.announce).toBeNull();
    expect(releaseStage(first.stage).announce).toEqual({ label: "Anziehen" });
  });

  it("announces nothing when nothing fell due", () => {
    expect(releaseStage(holdStage(OPEN_STAGE)).announce).toBeNull();
  });
});

describe("the eating question", () => {
  it("queues behind '… ist fertig' instead of cutting it off", () => {
    const speaking = markSpeaking(IDLE_SPEECH_STATE, 0, 2_000);
    expect(decideSpeech("ask", speaking, 500)).toEqual({ play: true, delayMs: 1_500 + ASK_DELAY_MS });
  });
});

describe("safety net", () => {
  it("opens the stage after eight seconds without an answer", async () => {
    const { STAGE_SAFETY_MS } = await import("./speechStage");
    expect(STAGE_SAFETY_MS).toBe(8_000);
  });
});
