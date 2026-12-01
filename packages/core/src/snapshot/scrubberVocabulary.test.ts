import { describe, expect, it } from "vitest";
import { scrubText } from "./scrubber";
describe("labels survive", () => {
  it("keeps real activity labels intact", () => {
    for (const l of ["Aufstehen (Morgen)","Morgen Routine","Schule","Logo","Essen","Einkaufen - Essen","Auto fahren","Garten","Abendessen","Abend Routine","Bett / Schlafen (Nacht)","Klo","Zähne putzen","Hände waschen","Pyjama anziehen","Buch lesen","Gesicht waschen","Wage","Anziehen"]) {
      expect(scrubText(l)).toBe(l);
    }
    expect(scrubText("Oma Petra besuchen")).toContain("{{NAME}}");
  });
});
