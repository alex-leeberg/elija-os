import { describe, expect, it } from "vitest";
import { decideTalkWish } from "./talkWish";

describe("decideTalkWish", () => {
  it("only ever speaks 'want' — no plan command", () => {
    expect(decideTalkWish("Auto fahren")).toEqual({ kind: "speak", intent: "want", label: "Auto fahren" });
  });
  it("stays silent without a label", () => {
    expect(decideTalkWish("  ")).toBeNull();
    expect(decideTalkWish(null)).toBeNull();
  });
});
