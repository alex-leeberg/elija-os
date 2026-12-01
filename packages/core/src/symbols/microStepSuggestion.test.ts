import { describe, expect, it } from "vitest";

import {
  cleanSuggestionLine,
  MICRO_STEP_SUGGESTION_MAX,
  parseMicroStepSuggestions,
} from "./microStepSuggestion";

describe("cleanSuggestionLine", () => {
  it("removes numbering, bullets, quotes and trailing punctuation", () => {
    expect(cleanSuggestionLine("1. Zahnpasta drauf.")).toBe("Zahnpasta drauf");
    expect(cleanSuggestionLine("- „Mund ausspülen“")).toBe("Mund ausspülen");
    expect(cleanSuggestionLine("   •  Bürste   nass machen ")).toBe("Bürste nass machen");
  });
});

describe("parseMicroStepSuggestions", () => {
  it("keeps a short list, drops empties, duplicates and chatter", () => {
    const steps = parseMicroStepSuggestions(
      [
        "1. Bürste nass machen",
        "",
        "2. Zahnpasta drauf",
        "3. bürste nass machen",
        "Das ist ein viel zu langer Satz, der offensichtlich keine Schrittbeschriftung mehr ist sondern Gerede",
        "4. Oben putzen",
      ].join("\n"),
    );
    expect(steps).toEqual(["Bürste nass machen", "Zahnpasta drauf", "Oben putzen"]);
  });

  it("never proposes more than six steps", () => {
    const steps = parseMicroStepSuggestions(
      Array.from({ length: 12 }, (_, i) => `${i + 1}. Schritt ${i + 1}`).join("\n"),
    );
    expect(steps).toHaveLength(MICRO_STEP_SUGGESTION_MAX);
  });

  it("returns nothing for junk", () => {
    expect(parseMicroStepSuggestions(null)).toEqual([]);
    expect(parseMicroStepSuggestions("   ")).toEqual([]);
  });
});
