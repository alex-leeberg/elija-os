import { describe, expect, it } from "vitest";

import { thumbCapacity } from "./thumbCapacity";

describe("thumbCapacity", () => {
  it("fits nothing when the value pill eats the whole width", () => {
    expect(thumbCapacity({ width: 90, reserved: 84, total: 4 })).toBe(0);
  });

  it("fits two thumbnails on a phone-sized pill", () => {
    expect(thumbCapacity({ width: 168, reserved: 84, total: 5 })).toBe(2);
  });

  it("fills the row on a wide pill", () => {
    expect(thumbCapacity({ width: 420, reserved: 84, total: 9 })).toBe(9);
  });

  it("never claims more pictures than exist", () => {
    expect(thumbCapacity({ width: 420, reserved: 84, total: 2 })).toBe(2);
  });

  it("never cuts a picture in half", () => {
    // Room for 3 thumbs + gaps is 32*3 + 4*3 = 108; 130 - 84 leaves 46 → one.
    expect(thumbCapacity({ width: 130, reserved: 84, total: 6 })).toBe(1);
  });

  it("is safe with an unmeasured pill", () => {
    expect(thumbCapacity({ width: Number.NaN, reserved: 84, total: 3 })).toBe(0);
    expect(thumbCapacity({ width: 400, reserved: 20, total: 0 })).toBe(0);
  });
});
