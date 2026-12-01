import { describe, expect, it } from "vitest";

import { infoBlockStyle } from "./infoPageBlockStyle";

describe("infoBlockStyle", () => {
  it("reads tone and icon from the slot key", () => {
    const style = infoBlockStyle("brown:bear");
    expect(style.tone).toBe("brown");
    expect(style.Icon).toBeDefined();
  });

  it("falls back to neutral slate for unknown or missing keys", () => {
    expect(infoBlockStyle(null).tone).toBe("slate");
    expect(infoBlockStyle("magenta:unicorn").tone).toBe("slate");
    expect(infoBlockStyle("").Icon).toBeDefined();
  });

  it("tolerates a tone without an icon", () => {
    expect(infoBlockStyle("green").tone).toBe("green");
  });
});
