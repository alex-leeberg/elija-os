import { describe, expect, it } from "vitest";

import { groupKidMessages, shortenSentence } from "./messageGroup";

describe("groupKidMessages", () => {
  it("keeps up to three sentences open without a toggle", () => {
    const group = groupKidMessages(["a", "b", "c"]);
    expect(group.layout).toBe("stack");
    expect(group.collapsible).toBe(false);
    expect(group.extraCount).toBe(0);
  });

  it("offers the toggle from the fourth sentence on", () => {
    expect(groupKidMessages(["a", "b", "c", "d"], { expanded: true }).collapsible).toBe(true);
  });

  it("collapses a burst into the rail only when the parent collapses", () => {
    const group = groupKidMessages(["a", "b", "c", "d", "e"]);
    expect(group.layout).toBe("rail");
    expect(group.extraCount).toBe(2);
    expect(group.messages).toHaveLength(5);
  });

  it("shows everything openly when expanded", () => {
    const group = groupKidMessages(["a", "b", "c", "d"], { expanded: true });
    expect(group.layout).toBe("stack");
    expect(group.messages).toHaveLength(4);
  });

  it("never drops a sentence", () => {
    const many = Array.from({ length: 40 }, (_, i) => `m${i}`);
    expect(groupKidMessages(many).messages).toEqual(many);
  });

  it("handles an empty group", () => {
    const group = groupKidMessages([]);
    expect(group.layout).toBe("stack");
    expect(group.collapsible).toBe(false);
  });
});

describe("shortenSentence", () => {
  it("leaves a short sentence alone", () => {
    expect(shortenSentence("Ich bin müde.")).toBe("Ich bin müde.");
  });

  it("truncates with an ellipsis", () => {
    expect(shortenSentence("Ich möchte ganz dringend nach draußen gehen jetzt", 20)).toBe(
      "Ich möchte ganz dri…",
    );
  });
});
