import { describe, expect, it } from "vitest";

import { formatMedicationDose } from "./timelineExport.server";

describe("formatMedicationDose", () => {
  it("prefers value_text when present (free-form dose wins)", () => {
    expect(formatMedicationDose(5, "1 tablet", "mg", "mg")).toBe("1 tablet");
  });

  it("trims and uses value_text even when numeric/unit also present", () => {
    expect(formatMedicationDose(2.5, "  half a sachet  ", "g", "g")).toBe(
      "half a sachet",
    );
  });

  it("ignores empty/whitespace value_text and falls back to numeric + unit", () => {
    expect(formatMedicationDose(5, "   ", "mg", null)).toBe("5 mg");
    expect(formatMedicationDose(5, "", "mg", null)).toBe("5 mg");
  });

  it("falls back to observation-level unit before type-level unit", () => {
    expect(formatMedicationDose(10, null, "ml", "mg")).toBe("10 ml");
  });

  it("falls back to metric-type unit when observation unit is null", () => {
    expect(formatMedicationDose(10, null, null, "mg")).toBe("10 mg");
  });

  it("returns bare number when neither unit is provided", () => {
    expect(formatMedicationDose(7, null, null, null)).toBe("7");
    expect(formatMedicationDose(7, null, "", "")).toBe("7");
  });

  it("handles decimal numerics cleanly", () => {
    expect(formatMedicationDose(2.5, null, "mg", null)).toBe("2.5 mg");
  });

  it("returns em-dash sentinel when nothing usable is present", () => {
    expect(formatMedicationDose(null, null, null, null)).toBe("—");
    expect(formatMedicationDose(undefined, undefined, undefined, undefined)).toBe(
      "—",
    );
    expect(formatMedicationDose(null, "  ", "mg", "mg")).toBe("—");
  });

  it("rejects non-finite numerics (NaN / Infinity)", () => {
    expect(formatMedicationDose(NaN, null, "mg", null)).toBe("—");
    expect(formatMedicationDose(Infinity, null, "mg", null)).toBe("—");
  });

  it("accepts zero as a valid numeric dose", () => {
    expect(formatMedicationDose(0, null, "mg", null)).toBe("0 mg");
  });

  it("trims surrounding whitespace from units", () => {
    expect(formatMedicationDose(5, null, "  mg  ", null)).toBe("5 mg");
  });
});
