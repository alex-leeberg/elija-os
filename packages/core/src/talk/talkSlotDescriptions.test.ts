import { describe, expect, it } from "vitest";

import { allTalkPhrases, TALK_BOARD } from "./talkBoard";
import { talkAreaSlotKey } from "./talkSymbols";
import { allTalkSlotDescriptions, talkSlotDescription } from "./talkSlotDescriptions";
import { TALK_PAUSE_ACTIONS } from "./talkPauseActions";
import { AUTOLOG_KINDS } from "../autolog/prompt";

describe("talkSlotDescriptions", () => {
  it("gives every fixed place a usable brief in both locales", () => {
    for (const locale of ["de", "en"] as const) {
      for (const area of TALK_BOARD) {
        expect(talkSlotDescription(talkAreaSlotKey(area.id), locale).length).toBeGreaterThan(20);
      }
      for (const phrase of allTalkPhrases()) {
        expect(talkSlotDescription(phrase.id, locale).length).toBeGreaterThan(20);
      }
    }
  });

  it("covers every place exactly once", () => {
    const keys = allTalkSlotDescriptions("de").map((row) => row.slotKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBe(
      TALK_BOARD.length + allTalkPhrases().length + TALK_PAUSE_ACTIONS.length + AUTOLOG_KINDS.length + 1,
    );
  });

  it("gives the fixed day-question places usable briefs", () => {
    expect(talkSlotDescription("talk.autolog.area", "de").length).toBeGreaterThan(20);
    for (const kind of AUTOLOG_KINDS) {
      expect(talkSlotDescription(`talk.autolog.${kind}`, "de").length).toBeGreaterThan(20);
    }
  });

  it("builds a brief for a family-fed tile out of its own name", () => {
    expect(talkSlotDescription("talk.food.banana", "de", "Banane")).toContain("Banane");
    expect(talkSlotDescription("talk.people.oma", "en", "Grandma")).toContain("Grandma");
    expect(talkSlotDescription("talk.topic.trains", "de", "Züge")).toContain("Züge");
  });

  it("returns nothing for an unknown place or a nameless tile", () => {
    expect(talkSlotDescription("talk.food.x", "de", null)).toBe("");
    expect(talkSlotDescription("nonsense", "de")).toBe("");
  });

  it("keeps fixed briefs free of a second visual style", () => {
    expect(talkSlotDescription("body.tired", "de")).not.toContain("Piktogramm");
    expect(talkSlotDescription("body.tired", "en")).not.toContain("pictogram");
  });

  it("keeps Pause & Help descriptions free of a second visual style", () => {
    for (const action of TALK_PAUSE_ACTIONS) {
      expect(talkSlotDescription(action.key, "de")).not.toContain("Piktogramm");
      expect(talkSlotDescription(action.key, "en")).not.toContain("pictogram");
    }
  });
});
