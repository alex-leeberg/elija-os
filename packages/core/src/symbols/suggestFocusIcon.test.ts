import { describe, expect, it } from "vitest";
import { suggestFocusIcon } from "./suggestFocusIcon";
describe("suggestFocusIcon", () => {
  it("school itself gets a book", () => expect(suggestFocusIcon("schule", "Schule")).toBe("book"));
  it("school-related gets the school icon", () => expect(suggestFocusIcon("morgenkreis", "Morgenkreis")).toBe("school"));
  it("car ride gets a car", () => expect(suggestFocusIcon("car-ride", "Auto fahren")).toBe("car"));
  it("swimming gets waves", () => expect(suggestFocusIcon("schwimmbad", "Schwimmbad")).toBe("waves"));
  it("unknown falls back to the talker bubble", () => expect(suggestFocusIcon("xyz", "Xyz")).toBe("message-circle"));
});
