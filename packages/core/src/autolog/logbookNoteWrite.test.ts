import { describe, expect, it } from "vitest";
import { planLogbookEntryWrite, planLogbookNoteWrite } from "./logbookNoteWrite";

describe("planLogbookNoteWrite", () => {
  it("inserts when the day has no logbook row yet", () => {
    expect(planLogbookNoteWrite(null, "  Guter Tag. ")).toEqual({ action: "insert", notes: "Guter Tag." });
  });

  it("writes into the row the morning sleep answer created instead of a second row", () => {
    expect(planLogbookNoteWrite({ id: "row-1", notes: null, isDeleted: false }, "Harter Tag.")).toEqual({
      action: "patch",
      id: "row-1",
      notes: "Harter Tag.",
    });
  });

  it("appends to an existing note and never overwrites it", () => {
    expect(planLogbookNoteWrite({ id: "row-1", notes: "Morgens ruhig.", isDeleted: false }, "Abends müde.")).toEqual({
      action: "patch",
      id: "row-1",
      notes: "Morgens ruhig.\n\nAbends müde.",
    });
  });

  it("does not duplicate the same note when it is saved twice", () => {
    expect(planLogbookNoteWrite({ id: "row-1", notes: "Abends müde.", isDeleted: false }, "Abends müde.").notes).toBe(
      "Abends müde.",
    );
  });

  it("revives a soft-deleted row because it still blocks a new one", () => {
    expect(planLogbookNoteWrite({ id: "row-9", notes: "alt", isDeleted: true }, "neu")).toEqual({
      action: "revive",
      id: "row-9",
      notes: "neu",
    });
  });

  it("refuses an empty note", () => {
    expect(() => planLogbookNoteWrite(null, "   ")).toThrow("autolog-missing-value");
  });
});

describe("planLogbookEntryWrite (bear / SMS)", () => {
  const none = { sleepRating: null, moodRating: null, notes: null };
  it("keeps an existing evening note and appends the bear's note", () => {
    const w = planLogbookEntryWrite({ id: "r", notes: "Abendtext.", isDeleted: false }, { ...none, notes: "Bär-Notiz." });
    expect(w).toEqual({ action: "patch", id: "r", fields: { notes: "Abendtext.\n\nBär-Notiz." } });
  });
  it("touches only the named rating", () => {
    const w = planLogbookEntryWrite({ id: "r", notes: "Abendtext.", isDeleted: false }, { ...none, moodRating: 4 });
    expect(w).toEqual({ action: "patch", id: "r", fields: { mood_rating: 4 } });
  });
  it("revives a soft-deleted row instead of inserting a second one", () => {
    const w = planLogbookEntryWrite({ id: "r", notes: "alt", isDeleted: true }, { ...none, sleepRating: 3 });
    expect(w).toEqual({
      action: "revive",
      id: "r",
      fields: { sleep_rating: 3, mood_rating: null, notes: null, is_deleted: false },
    });
  });
  it("inserts when the day has no row", () => {
    expect(planLogbookEntryWrite(null, { ...none, notes: " Hi " })).toEqual({ action: "insert", fields: { notes: "Hi" } });
  });
});
