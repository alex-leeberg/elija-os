import { describe, expect, it } from "vitest";
import { parseBearPresence, showBearSpotlight } from "./bearPresence";

describe("bear presence", () => {
  it("defaults to voice only for unknown values", () => {
    expect(parseBearPresence(null)).toBe("picture");
    expect(parseBearPresence("loud")).toBe("picture");
    expect(parseBearPresence("animated")).toBe("animated");
  });
  it("shows the spotlight only while a bear line plays outside Pro", () => {
    expect(showBearSpotlight("picture", "Jetzt Anziehen.", { adultMode: false })).toBe(true);
    expect(showBearSpotlight("off", "Jetzt Anziehen.", { adultMode: false })).toBe(false);
    expect(showBearSpotlight("animated", null, { adultMode: false })).toBe(false);
    expect(showBearSpotlight("picture", "Jetzt Anziehen.", { adultMode: true })).toBe(false);
  });
});
