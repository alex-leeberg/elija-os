import { describe, expect, it } from "vitest";
import { initialFocusIcon, resolveFocusIcon } from "./focusIcon";

describe("focus icon defaults", () => {
  it("suggests a car for a new car activity", () => expect(initialFocusIcon(undefined, "auto-fahren", "Auto fahren")).toBe("car"));
  it("preserves the parent's choice", () => expect(initialFocusIcon("heart", "schule", "Schule", "book")).toBe("heart"));
  it("preserves explicit clearing on creation", () => expect(initialFocusIcon(null, "schule", "Schule", "book")).toBeNull());
  it("inherits the canonical icon before keyword guesses", () => expect(initialFocusIcon(undefined, "schule", "Schule", "book-open")).toBe("book-open"));
  it("uses canon when the family has no icon", () => expect(resolveFocusIcon(null, "book")).toBe("book"));
  it("keeps family corrections ahead of canon", () => expect(resolveFocusIcon("heart", "book")).toBe("heart"));
  it("leaves unknown activities to the talker bubble", () => expect(resolveFocusIcon(null, null)).toBeNull());
});