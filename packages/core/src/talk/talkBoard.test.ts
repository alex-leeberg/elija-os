import { describe, expect, it } from "vitest";

import {
  TALK_BOARD,
  TALK_MAX_TILES,
  allTalkPhrases,
  isTalkAreaOpen,
  talkArea,
  talkAreaSlot,
  talkPhrase,
  talkPhrasesFor,
} from "./talkBoard";

describe("talkBoard", () => {
  it("has exactly eight areas on slots 1..8", () => {
    expect(TALK_BOARD).toHaveLength(TALK_MAX_TILES);
    expect(TALK_BOARD.map((a) => a.slot)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("keeps the places fixed", () => {
    expect(talkAreaSlot("feeling")).toBe(1);
    expect(talkAreaSlot("body")).toBe(2);
    expect(talkAreaSlot("food")).toBe(3);
    expect(talkAreaSlot("wish")).toBe(4);
    expect(talkAreaSlot("people")).toBe(5);
    expect(talkAreaSlot("topic")).toBe(6);
    expect(talkAreaSlot("wrong")).toBe(7);
    expect(talkAreaSlot("repair")).toBe(8);
  });

  it("never puts more than eight phrases on a level", () => {
    for (const area of TALK_BOARD) {
      expect(area.phrases.length).toBeLessThanOrEqual(TALK_MAX_TILES);
    }
  });

  it("marks every filled area open; family-fed areas carry no fixed phrases", () => {
    expect(isTalkAreaOpen("feeling")).toBe(true);
    expect(isTalkAreaOpen("body")).toBe(true);
    expect(isTalkAreaOpen("wish")).toBe(true);
    expect(isTalkAreaOpen("wrong")).toBe(true);
    expect(isTalkAreaOpen("repair")).toBe(true);
    expect(isTalkAreaOpen("food")).toBe(true);
    expect(isTalkAreaOpen("people")).toBe(true);
    expect(isTalkAreaOpen("topic")).toBe(true);
  });

  it("uses unique phrase ids and finds them again", () => {
    const ids = allTalkPhrases().map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(talkPhrase("body.thirsty")?.area).toBe("body");
    expect(talkPhrase("feeling.happy")?.glyph.length).toBeGreaterThan(0);
    expect(TALK_BOARD.every((area) => area.symbolKey.length > 0)).toBe(true);
    expect(allTalkPhrases().every((phrase) => phrase.symbolKey.length > 0)).toBe(true);
  });

  it("offers repair actions on the last area", () => {
    const repair = talkPhrasesFor("repair");
    expect(repair.find((p) => p.action === "repeatLast")?.id).toBe("repair.again");
    expect(repair.find((p) => p.action === "louder")?.id).toBe("repair.louder");
  });

  it("keeps the family-fed places free of tile phrases", () => {
    expect(talkArea("food")?.phrases).toHaveLength(0);
    expect(talkArea("topic")?.phrases).toHaveLength(0);
    // People carries exactly one non-tile sentence: the parent button.
    expect(talkPhrasesFor("people").map((p) => p.id)).toEqual(["people.wantParent"]);
  });

});
