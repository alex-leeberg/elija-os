import { describe, expect, it } from "vitest";

import { normalizeLabel, scoreEntry, searchToolbox } from "./toolboxSearch";

describe("normalizeLabel", () => {
  it("lowercases and strips diacritics", () => {
    expect(normalizeLabel("  Zähne Pützen ")).toBe("zahne putzen");
  });
});

describe("scoreEntry", () => {
  it("ranks prefix above substring above fuzzy", () => {
    const prefix = scoreEntry("Aufstehen", "au")!;
    const substring = scoreEntry("Spaziergang mit Auto", "au")!;
    const fuzzy = scoreEntry("Aufstehen", "afs")!;
    expect(prefix).toBeGreaterThan(substring);
    expect(substring).toBeGreaterThan(fuzzy);
  });

  it("matches word starts as prefix quality", () => {
    expect(scoreEntry("Essen im Kinderwagen", "kind")).toBeGreaterThan(600);
  });

  it("returns null when characters are missing", () => {
    expect(scoreEntry("Klo", "xyz")).toBeNull();
  });

  it("treats an empty query as a neutral match", () => {
    expect(scoreEntry("Klo", "  ")).toBe(0);
  });
});

describe("searchToolbox", () => {
  const concepts = [
    { label: "Autofahren" },
    { label: "Aufstehen" },
    { label: "Klo" },
  ];
  const routines = [{ name: "Abendroutine" }, { name: "Schule" }];

  it("passes both lists through for a blank query", () => {
    const result = searchToolbox({ concepts, routines, query: "" });
    expect(result.concepts).toBe(concepts);
    expect(result.routines).toBe(routines);
  });

  it("filters activities and routines simultaneously", () => {
    const result = searchToolbox({ concepts, routines, query: "au" });
    expect(result.concepts.map((c) => c.label)).toEqual(["Aufstehen", "Autofahren"]);
    expect(result.routines.map((r) => r.name)).toEqual([]);
  });

  it("reflects renamed labels immediately", () => {
    const renamed = [{ label: "Zähneputzen" }];
    expect(searchToolbox({ concepts: renamed, routines: [], query: "zahne" }).concepts).toHaveLength(1);
  });

  it("respects priority then usage as tiebreakers", () => {
    const tied = [
      { label: "Baden", priority: 0, usageCount: 9 },
      { label: "Baden", priority: 5, usageCount: 1 },
    ];
    const result = searchToolbox({ concepts: tied, routines: [], query: "bad" });
    expect(result.concepts[0].priority).toBe(5);
  });
});

describe("bilingual toolbox search", () => {
  it("finds a German activity by its English translation", () => {
    const r = searchToolbox({
      concepts: [{ label: "Zähne putzen" }, { label: "Essen" }],
      routines: [],
      query: "brush",
      altLabel: (l) => (l === "Zähne putzen" ? "Brush teeth" : null),
    });
    expect(r.concepts.map((c) => c.label)).toEqual(["Zähne putzen"]);
  });
});
