import { describe, expect, it } from "vitest";

import { stripLeadingBearIdentity } from "./normalizeBearIdentity";

describe("stripLeadingBearIdentity", () => {
  it("removes a leading legacy bear identity", () => {
    expect(stripLeadingBearIdentity("🐻 Erinnerung: Hallo")).toBe("Erinnerung: Hallo");
    expect(stripLeadingBearIdentity(" 🐻💤 Pausiert")).toBe("Pausiert");
  });

  it("preserves bears inside user content", () => {
    expect(stripLeadingBearIdentity("Mein Teddy 🐻 bleibt hier")).toBe("Mein Teddy 🐻 bleibt hier");
  });
});