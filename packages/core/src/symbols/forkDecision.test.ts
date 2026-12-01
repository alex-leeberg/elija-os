import { describe, expect, it } from "vitest";

import { forkName, installedSetName, needsFork } from "./forkDecision";

const A = "aaaaaaaa-0000-4000-a000-000000000001";
const B = "bbbbbbbb-0000-4000-a000-000000000002";

describe("needsFork", () => {
  it("never forks a set the caller owns", () => {
    for (const visibility of ["official", "community", "private"] as const) {
      expect(needsFork({ setFamilyId: A, callerFamilyId: A, visibility })).toBe(false);
    }
  });

  it("forks any foreign set before a write", () => {
    expect(needsFork({ setFamilyId: A, callerFamilyId: B, visibility: "community" })).toBe(true);
    expect(needsFork({ setFamilyId: A, callerFamilyId: B, visibility: "official" })).toBe(true);
    // A private foreign set should not be readable at all, but if a write ever
    // reaches here it must still not mutate the other tenant's row.
    expect(needsFork({ setFamilyId: A, callerFamilyId: B, visibility: "private" })).toBe(true);
  });
});

describe("forkName", () => {
  it("appends the copy marker", () => {
    expect(forkName("Metacom")).toBe("Metacom (Kopie)");
    expect(forkName("  Peppa Pig  ")).toBe("Peppa Pig (Kopie)");
  });

  it("does not stack the marker endlessly", () => {
    expect(forkName("Metacom (Kopie)")).toBe("Metacom (Kopie) 2");
  });

  it("stays within the 120 char column budget", () => {
    expect(forkName("x".repeat(200)).length).toBeLessThanOrEqual(120);
  });
});

describe("installedSetName", () => {
  it("names the copy after the child", () => {
    expect(installedSetName("Klar by ElijaOS", "Elija")).toBe(
      "Klar by ElijaOS für Elija",
    );
    expect(installedSetName("Real World", "Mia", "en")).toBe("Real World for Mia");
  });

  it("falls back warmly when no child name exists", () => {
    expect(installedSetName("Metacom", null)).toBe("Metacom für dein Kind");
    expect(installedSetName("Metacom", "   ", "en-GB")).toBe("Metacom for your child");
  });

  it("suffixes genuine additional copies only", () => {
    expect(installedSetName("Metacom", "Elija", "de", 1)).toBe("Metacom für Elija");
    expect(installedSetName("Metacom", "Elija", "de", 2)).toBe("Metacom für Elija 2");
  });

  it("caps the length", () => {
    expect(installedSetName("x".repeat(200), "Elija").length).toBe(120);
  });
});
