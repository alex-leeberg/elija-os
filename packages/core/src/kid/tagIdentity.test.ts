import { describe, expect, it } from "vitest";

import { humanizeTag, resolveTagIdentities, resolveTagIdentity } from "./tagIdentity";

describe("humanizeTag", () => {
  it("capitalises every word and keeps the connector", () => {
    expect(humanizeTag("regulation & safe spaces")).toBe("Regulation & Safe Spaces");
  });

  it("treats underscores and slashes as separators", () => {
    expect(humanizeTag("familien_mahlzeit")).toBe("Familien Mahlzeit");
  });
});

describe("resolveTagIdentity", () => {
  it("falls back to the humanised tag with no rows at all", () => {
    const id = resolveTagIdentity("freizeit");
    expect(id.parentLabel).toBe("Freizeit");
    expect(id.kidLabel).toBe("Freizeit");
    expect(id.kidVisible).toBe(true);
    expect(id.lucideIcon).toBeNull();
    expect(id.kidCoverPath).toBeNull();
  });

  it("prefers the family row over the shared standard", () => {
    const id = resolveTagIdentity(
      "freizeit",
      { displayLabel: "Spielzeit", lucideIcon: "gamepad" },
      { displayLabel: "Freie Zeit", lucideIcon: "palette", kidLabel: "Spielen" },
    );
    expect(id.parentLabel).toBe("Spielzeit");
    expect(id.lucideIcon).toBe("gamepad");
    // No family kid label → the shared standard still applies.
    expect(id.kidLabel).toBe("Spielen");
  });

  it("shortens the parent label for the child when no kid label is set", () => {
    const id = resolveTagIdentity("regulation & safe spaces", null, null, { andWord: "und" });
    expect(id.parentLabel).toBe("Regulation & Safe Spaces");
    expect(id.kidLabel.split(" ").length).toBeLessThanOrEqual(2);
  });

  it("treats blank strings as absent", () => {
    const id = resolveTagIdentity("bad", { displayLabel: "   ", kidLabel: "" }, null);
    expect(id.parentLabel).toBe("Bad");
    expect(id.kidLabel).toBe("Bad");
  });

  it("lets the family unhide a category the standard hides", () => {
    const id = resolveTagIdentity("schule", { kidVisible: true }, { kidVisible: false });
    expect(id.kidVisible).toBe(true);
  });

  it("uses the standard visibility when the family said nothing", () => {
    const id = resolveTagIdentity("schule", {}, { kidVisible: false });
    expect(id.kidVisible).toBe(false);
  });
});

describe("resolveTagIdentities", () => {
  it("dedupes, lowercases and resolves every tag once", () => {
    const map = resolveTagIdentities(
      ["Freizeit", "freizeit", "bad"],
      { freizeit: { displayLabel: "Spielzeit" } },
      { bad: { kidLabel: "Baden" } },
    );
    expect(Object.keys(map).sort()).toEqual(["bad", "freizeit"]);
    expect(map.freizeit?.parentLabel).toBe("Spielzeit");
    expect(map.bad?.kidLabel).toBe("Baden");
  });
});
