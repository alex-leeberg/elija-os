import { describe, expect, it } from "vitest";
import { noteDayKeyFor } from "./carriedNoteDay";

describe("noteDayKeyFor", () => {
  it("files a carried bedtime card's note on the evening it came from", () => {
    expect(noteDayKeyFor({ carried_from_night: true, carried_from_date: "2026-11-09" }, "2026-11-10")).toBe("2026-11-09");
  });
  it("keeps today for ordinary cards", () => {
    expect(noteDayKeyFor({}, "2026-11-10")).toBe("2026-11-10");
    expect(noteDayKeyFor(null, "2026-11-10")).toBe("2026-11-10");
  });
});
