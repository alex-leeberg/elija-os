import { describe, expect, it } from "vitest";

import {
  activeTalkWordings,
  normalizeTalkWording,
  resolveTalkWording,
  talkWordingHistory,
  TALK_WORDING_MAX_LENGTH,
} from "./talkWording";

const row = (over: Partial<Parameters<typeof activeTalkWordings>[0][number]> = {}) => ({
  familyId: null as string | null,
  phraseId: "body.pain",
  locale: "de",
  text: "Mir tut was weh.",
  isActive: true,
  ...over,
});

describe("normalizeTalkWording", () => {
  it("collapses whitespace and keeps a plain sentence", () => {
    expect(normalizeTalkWording("  Mir   tut\nwas weh. ")).toBe("Mir tut was weh.");
  });

  it("refuses empty, overlong, linked and marked-up text", () => {
    expect(normalizeTalkWording("   ")).toBeNull();
    expect(normalizeTalkWording("a".repeat(TALK_WORDING_MAX_LENGTH + 1))).toBeNull();
    expect(normalizeTalkWording("Schau https://x.de an")).toBeNull();
    expect(normalizeTalkWording("<b>Weh</b>")).toBeNull();
  });
});

describe("activeTalkWordings", () => {
  it("lets the family's wording win over the founder standard", () => {
    const rows = [row(), row({ familyId: "f1", text: "Aua." })];
    expect(activeTalkWordings(rows, "f1", "de").get("body.pain")).toBe("Aua.");
    expect(activeTalkWordings(rows, "f2", "de").get("body.pain")).toBe("Mir tut was weh.");
  });

  it("ignores retired rows, other locales and other families", () => {
    const rows = [
      row({ isActive: false }),
      row({ locale: "en", text: "It hurts." }),
      row({ familyId: "other", text: "Fremd." }),
    ];
    expect(activeTalkWordings(rows, "f1", "de").size).toBe(0);
    expect(activeTalkWordings(rows, "f1", "en").get("body.pain")).toBe("It hurts.");
  });

  it("falls back to the sentence in the code", () => {
    expect(
      resolveTalkWording([], {
        familyId: "f1",
        phraseId: "body.pain",
        locale: "de",
        fallback: "Ich habe Schmerzen.",
      }),
    ).toBe("Ich habe Schmerzen.");
  });
});

describe("talkWordingHistory", () => {
  it("returns newest first, without duplicate wordings", () => {
    const history = talkWordingHistory([
      { text: "Aua.", isActive: true, createdAt: "2026-09-02T10:00:00Z" },
      { text: "Alt.", isActive: false, createdAt: "2026-09-01T10:00:00Z" },
      { text: "Aua.", isActive: false, createdAt: "2026-08-30T10:00:00Z" },
    ]);
    expect(history.map((entry) => entry.text)).toEqual(["Aua.", "Alt."]);
  });
});
