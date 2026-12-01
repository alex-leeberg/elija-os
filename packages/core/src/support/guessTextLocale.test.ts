import { describe, expect, it } from "vitest";
import { guessTextLocale } from "./guessTextLocale";

describe("guessTextLocale", () => {
  it("detects German", () => expect(guessTextLocale("Hallo, danke für deine Nachricht!")).toBe("de"));
  it("detects English", () => expect(guessTextLocale("Hi, thanks for your message and the details.")).toBe("en"));
  it("falls back to German when unclear", () => expect(guessTextLocale("Ok 👍")).toBe("de"));
});
