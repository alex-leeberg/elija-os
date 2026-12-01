import { describe, expect, it } from "vitest";

import { AUTOLOG_CHILD_NOTE, AUTOLOG_PARENT_NOTE, TALK_FOOD_NOTE, isChildFoodNote, isTalkerOncePerDay } from "./childNote";

describe("food row markers", () => {
  it("card answer by the child never falls under the talker's once-per-day rule", () => {
    expect(AUTOLOG_CHILD_NOTE).not.toBe(TALK_FOOD_NOTE);
    expect(isTalkerOncePerDay(AUTOLOG_CHILD_NOTE)).toBe(false);
    expect(isTalkerOncePerDay(TALK_FOOD_NOTE)).toBe(true);
  });
  it("both child doors count as the child's own answer, parent does not", () => {
    expect(isChildFoodNote(TALK_FOOD_NOTE)).toBe(true);
    expect(isChildFoodNote(AUTOLOG_CHILD_NOTE)).toBe(true);
    expect(isChildFoodNote(AUTOLOG_PARENT_NOTE)).toBe(false);
  });
});
