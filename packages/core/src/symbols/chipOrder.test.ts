import { describe, expect, it } from "vitest";

import { pinSelectedFirst } from "./chipOrder";

describe("pinSelectedFirst", () => {
  it("moves selected options to the front, keeping relative order", () => {
    const out = pinSelectedFirst(["a", "b", "c", "d"], (v) => v === "b" || v === "d");
    expect(out).toEqual(["b", "d", "a", "c"]);
  });

  it("keeps the order untouched when nothing is selected", () => {
    expect(pinSelectedFirst(["a", "b"], () => false)).toEqual(["a", "b"]);
  });

  it("never drops or duplicates an option", () => {
    const input = [1, 2, 3, 4, 5];
    const out = pinSelectedFirst(input, (v) => v % 2 === 0);
    expect(out.slice().sort()).toEqual(input);
  });
});
