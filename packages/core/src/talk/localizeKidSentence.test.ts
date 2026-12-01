import { describe, expect, it } from "vitest";
import { localizeKidSentence } from "./localizeKidSentence";

const tr = (l: string) => (l === "Hände waschen" ? "Wash hands" : l);

describe("localizeKidSentence", () => {
  it("translates a fixed talker line for an English reader", () => {
    expect(localizeKidSentence("„Ich bin müde.“", "en")).toBe("“I am tired.”");
  });
  it("keeps the activity slot and translates it", () => {
    expect(localizeKidSentence("„Ich brauche Hilfe bei Hände waschen.“", "en", tr)).toBe("“I need help with Wash hands.”");
    expect(localizeKidSentence("Ich möchte nicht Hände waschen.", "en", tr)).toBe("I don't want Wash hands.");
  });
  it("leaves German readers and unknown sentences untouched", () => {
    expect(localizeKidSentence("„Ich bin müde.“", "de")).toBe("„Ich bin müde.“");
    expect(localizeKidSentence("Hallo Welt", "en")).toBe("Hallo Welt");
  });
});
