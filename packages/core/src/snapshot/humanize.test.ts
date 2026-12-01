import { describe, expect, it } from "vitest";

import { humanizePlaceholders, scrubText } from "./scrubber";

describe("demo humanization", () => {
  it("replaces name placeholders with a natural string", () => {
    expect(humanizePlaceholders(scrubText("Mary Besuch"))).toBe("Elija Besuch");
    expect(humanizePlaceholders("{{NAME}} spielen")).toBe("Elija spielen");
  });

  it("collapses repeated name replacements joined by a connector", () => {
    expect(humanizePlaceholders("{{NAME}} & {{NAME}} besuchen")).toBe("Elija besuchen");
    expect(humanizePlaceholders("{{NAME}} {{NAME}}")).toBe("Elija");
  });

  it("replaces email and phone placeholders", () => {
    expect(humanizePlaceholders("Mail {{EMAIL}}")).toBe("Mail hallo@elija.life");
    expect(humanizePlaceholders("Tel {{PHONE}}")).toBe("Tel 0170 0000000");
  });

  it("keeps everyday and symbol-set vocabulary out of the scrubber", () => {
    for (const label of [
      "Pizza backen",
      "Pool",
      "iPad Zeit",
      "Medizin",
      "10 Minuten Pause",
      "Kuscheln / Kitzeln",
      "Spielzeit Kinderzimmer",
      "Wochenend-Ausflug",
      "Metacom",
      "Peppa Pig",
      "Fotos",
    ]) {
      expect(scrubText(label)).toBe(label);
    }
  });

  it("still scrubs real personal names", () => {
    expect(scrubText("Sara Kleinschild")).toBe("{{NAME}}");
  });
});
