import { describe, expect, it } from "vitest";

import { allTalkPhrases } from "./talkBoard";
import { TALK_SPEAKER, allTalkTexts, isTalkText, talkPhraseText } from "./talkUtterance";

describe("talkUtterance", () => {
  it("has one wording per phrase in both locales", () => {
    for (const phrase of allTalkPhrases()) {
      expect(talkPhraseText(phrase.id, "de")).toBeTruthy();
      expect(talkPhraseText(phrase.id, "en")).toBeTruthy();
    }
  });

  it("speaks in the child's voice", () => {
    expect(TALK_SPEAKER).toBe("child");
    expect(allTalkTexts("de").every((entry) => entry.speaker === "child")).toBe(true);
  });

  it("says the sentences the way a child says them", () => {
    expect(talkPhraseText("body.tooLoud", "de")).toBe("Es ist zu laut.");
    expect(talkPhraseText("wrong.something", "en")).toBe("Something is wrong.");
  });

  it("covers every board phrase in the clip pack", () => {
    expect(allTalkTexts("de").length).toBeGreaterThanOrEqual(allTalkPhrases().length);
  });

  it("recognises its own wordings and refuses free text", () => {
    expect(isTalkText("  Ich habe Durst. ", "de")).toBe(true);
    expect(isTalkText("Ich möchte Schokolade kaufen.", "de")).toBe(false);
  });
});
