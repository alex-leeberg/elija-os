import { describe, expect, it } from "vitest";
import { stackRepeatedMessages } from "./messageGroup";

const m = (sender: string, sentence: string, min: number, area: string | null = null) => ({
  sender, sentence, area, createdAt: new Date(Date.UTC(2026, 10, 11, 10, min)).toISOString(),
});

describe("stackRepeatedMessages", () => {
  it("stacks a repeated child+bear pair three times into one", () => {
    const list = [0, 1, 2].flatMap((n) => [m("child", "Ich freue mich", n), m("bear", "Noch einmal schlafen", n)]);
    const s = stackRepeatedMessages(list);
    expect(s).toHaveLength(1);
    expect(s[0]!.count).toBe(3);
    expect(s[0]!.unit).toHaveLength(2);
    expect(s[0]!.all).toHaveLength(6);
  });
  it("stacks the same sentence tapped four times", () => {
    const s = stackRepeatedMessages([0, 0, 1, 1].map((n) => m("child", "Hilfe", n)));
    expect(s.map((x) => x.count)).toEqual([4]);
  });
  it("keeps food taps more than 3 minutes apart separate", () => {
    const s = stackRepeatedMessages([m("child", "Toast", 0, "food"), m("child", "Toast", 1, "food"), m("child", "Toast", 10, "food")]);
    expect(s.map((x) => x.count)).toEqual([2, 1]);
  });
  it("never stacks different sentences", () => {
    expect(stackRepeatedMessages([m("child", "A", 0), m("child", "B", 0)]).map((x) => x.count)).toEqual([1, 1]);
  });
});
