import { describe, expect, it } from "vitest";

import {
  buildChoiceCategories,
  choiceCategoryLabel,
  countChoiceReach,


  choiceScore,
  isBlockedChoiceTag,
  rankByChildChoice,
  rankChoiceActivities,
  resolveChildChoiceMode,
  resolveChildChoiceRelease,
  resolveVetoSplice,
  selectableChoiceConcepts,
  selectableFlowConcepts,
  rankFlowActivities,
  type ChildChoiceConcept,
  type ChildChoiceStat,
} from "./childChoice";

function concept(
  id: string,
  label: string,
  tags: string[],
  released: boolean | null,
  extra: Partial<ChildChoiceConcept> = {},
): ChildChoiceConcept {
  return { id, label, tags, childChoiceReleased: released, ...extra };
}

const stat = (id: string, chosen: number, veto: number): ChildChoiceStat => ({
  activityConceptId: id,
  chosenCount: chosen,
  vetoCount: veto,
});

describe("resolveChildChoiceMode", () => {
  it("prefers the explicit activity class", () => {
    expect(resolveChildChoiceMode({ childChoiceMode: "fixed_anchor", registryDefaultMode: "free_choice", childChoiceReleased: true })).toBe("fixed_anchor");
    expect(resolveChildChoiceMode({ childChoiceMode: "free_choice", childChoiceReleased: false })).toBe("free_choice");
  });

  it("falls back to the registry class, legacy release, then flexible", () => {
    expect(resolveChildChoiceMode({ childChoiceMode: null, registryDefaultMode: "fixed_anchor", childChoiceReleased: true })).toBe("fixed_anchor");
    expect(resolveChildChoiceMode({ childChoiceReleased: true })).toBe("free_choice");
    expect(resolveChildChoiceMode({ childChoiceReleased: false })).toBe("fixed_anchor");
    expect(resolveChildChoiceMode({ childChoiceReleased: null })).toBe("flexible");
  });
});

describe("resolveChildChoiceRelease", () => {
  it("prefers the explicit family value", () => {
    expect(resolveChildChoiceRelease({ childChoiceMode: "fixed_anchor", childChoiceReleased: true, registryDefault: true })).toBe(false);
    expect(resolveChildChoiceRelease({ childChoiceMode: "free_choice", childChoiceReleased: false, registryDefault: false })).toBe(true);
  });

  it("falls back to the registry default and then to false", () => {
    expect(resolveChildChoiceRelease({ childChoiceReleased: null, registryDefault: true })).toBe(true);
    expect(resolveChildChoiceRelease({ childChoiceReleased: null })).toBe(false);
    expect(resolveChildChoiceRelease({ childChoiceReleased: undefined, registryDefault: null })).toBe(false);
  });
});

describe("blocked tags", () => {
  it("never offers outings or logistics", () => {
    expect(isBlockedChoiceTag("Ausflug")).toBe(true);
    expect(isBlockedChoiceTag(" schule ")).toBe(true);
    expect(isBlockedChoiceTag("freizeit")).toBe(false);
  });

  it("shows every activity the family marked as Flow, whatever its category", () => {
    const list = [
      concept("a", "Trampolin", ["regulation & safe spaces"], true, { flowChoiceReleased: true }),
      concept("b", "Malen", ["freizeit"], true, { registryFlowDefault: true }),
      concept("c", "Hausaufgaben", ["pflicht"], true, { flowChoiceReleased: true }),
      concept("d", "Baden", ["bad"], true, { flowChoiceReleased: true }),
      concept("e", "Schwimmbad", ["ausflug"], true, { flowChoiceReleased: true }),
    ];
    expect(selectableFlowConcepts(list).map((item) => item.id)).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("a shared Flow default still respects the blocklist; a family 'no' wins", () => {
    const list = [
      concept("a", "Zoo", ["ausflug"], true, { registryFlowDefault: true }),
      concept("b", "Malen", ["freizeit"], true, { registryFlowDefault: true, flowChoiceReleased: false }),
    ];
    expect(selectableFlowConcepts(list)).toEqual([]);
  });

  it("ranks the flat Flow list by the child's choices, then A–Z, uncapped", () => {
    const list = Array.from({ length: 12 }, (_, i) =>
      concept(`c${i}`, `Akt ${String(i).padStart(2, "0")}`, ["freizeit"], true, { flowChoiceReleased: true }),
    );
    const ranked = rankFlowActivities(list, [{ activityConceptId: "c7", chosenCount: 3, vetoCount: 0 }]);
    expect(ranked).toHaveLength(12);
    expect(ranked[0]!.id).toBe("c7");
    expect(ranked[1]!.id).toBe("c0");
  });

  it("requires an explicit family or shared Flow release", () => {
    const list = [
      concept("a", "Garten", ["freizeit"], true),
      concept("b", "Kabel wedeln", ["sensory"], false, { flowChoiceReleased: true }),
      concept("c", "Wasser", ["regulation & safe spaces"], null, { registryFlowDefault: true }),
    ];
    expect(selectableFlowConcepts(list).map((item) => item.id)).toEqual(["b", "c"]);
  });

  it("drops released concepts that carry a blocked tag", () => {
    const list = [
      concept("a", "Zoo", ["freizeit", "ausflug"], true),
      concept("b", "Kuscheln", ["regulation & safe spaces"], true),
      concept("c", "Zähne", ["bad"], true),
      concept("d", "Malen", ["freizeit"], null, { registryDefault: false }),
      concept("e", "Hilfe holen", ["freizeit"], true, { childChoiceMode: "flexible" }),
    ];
    expect(selectableChoiceConcepts(list).map((c) => c.id)).toEqual(["b"]);
  });
});

describe("ranking", () => {
  it("lifts chosen, sinks vetoed, but never removes", () => {
    expect(choiceScore(stat("x", 3, 1))).toBe(5);
    expect(choiceScore(undefined)).toBe(0);
    const list = [
      concept("a", "Autofahren", ["regulation & safe spaces"], true),
      concept("b", "Bürsten", ["regulation & safe spaces"], true),
      concept("c", "Cello", ["regulation & safe spaces"], true),
    ];
    const ranked = rankChoiceActivities(list, [stat("c", 4, 0), stat("a", 0, 3)]);
    expect(ranked.map((c) => c.id)).toEqual(["c", "b", "a"]);
    expect(ranked).toHaveLength(3);
  });

  it("caps the number of activities the child sees", () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      concept(`c${i}`, `A${i}`, ["freizeit"], true),
    );
    expect(rankChoiceActivities(many, [])).toHaveLength(8);
  });
});

describe("buildChoiceCategories", () => {
  const concepts = [
    concept("a", "Autofahren", ["regulation & safe spaces"], true, { imageUrl: "auto.png" }),
    concept("b", "Bürsten", ["regulation & safe spaces"], true, { imageUrl: "brush.png" }),
    concept("c", "Malen", ["freizeit"], true),
    concept("d", "Zoo", ["ausflug"], true),
    concept("e", "Geheim", ["freizeit"], false),
  ];

  it("groups only selectable concepts into their first non-blocked tag", () => {
    const cats = buildChoiceCategories(concepts, []);
    expect(cats.map((c) => c.tag).sort()).toEqual(["freizeit", "regulation & safe spaces"]);
    const freizeit = cats.find((c) => c.tag === "freizeit")!;
    expect(freizeit.activities.map((a) => a.id)).toEqual(["c"]);
  });

  it("orders categories by the child's own choices", () => {
    const cats = buildChoiceCategories(concepts, [stat("c", 5, 0)]);
    expect(cats[0]!.tag).toBe("freizeit");
  });

  it("collages the category's own pictures unless the parent picked one", () => {
    // Collage is the standard: a category shows what lives inside it.
    const auto = buildChoiceCategories(concepts, [stat("b", 3, 0)]);
    expect(auto.find((c) => c.tag === "regulation & safe spaces")!.cover.urls[0]).toBe("brush.png");
    // A stored picture only wins when the parent switched the tile to it.
    const manual = buildChoiceCategories(concepts, [], {
      coverByTag: { "regulation & safe spaces": "parent.png" },
      coverModeByTag: { "regulation & safe spaces": "image" },
    });
    const category = manual.find((c) => c.tag === "regulation & safe spaces")!;
    expect(category.cover).toEqual({ kind: "single", urls: ["parent.png"] });
    expect(category.coverImageUrl).toBe("parent.png");
  });


  it("caps the number of categories", () => {
    const many = Array.from({ length: 11 }, (_, i) => concept(`x${i}`, `X${i}`, [`tag${i}`], true));
    expect(buildChoiceCategories(many, [])).toHaveLength(8);
  });

  it("drops categories the parent switched off for the child", () => {
    const cats = buildChoiceCategories(concepts, [], { hiddenTags: ["Freizeit"] });
    expect(cats.map((c) => c.tag)).toEqual(["regulation & safe spaces"]);
  });

  it("carries the curated child-facing label through", () => {
    const cats = buildChoiceCategories(concepts, [], { labelByTag: { freizeit: "Spielen" } });
    expect(cats.find((c) => c.tag === "freizeit")!.label).toBe("Spielen");
    expect(cats.find((c) => c.tag === "regulation & safe spaces")!.label).toBeNull();
  });
});

describe("countChoiceReach", () => {
  const concepts = [
    concept("a", "Autofahren", ["regulation & safe spaces"], true),
    concept("b", "Bürsten", ["regulation & safe spaces"], false),
    concept("c", "Malen", ["freizeit"], true),
    concept("d", "Zoo", ["ausflug"], true),
  ];

  it("counts what the child really reaches against the total", () => {
    const reach = countChoiceReach(concepts, []);
    expect(reach["regulation & safe spaces"]).toEqual({ reach: 1, total: 2 });
    expect(reach["freizeit"]).toEqual({ reach: 1, total: 1 });
    // Blocked tag: released, but never offered.
    expect(reach["ausflug"]).toEqual({ reach: 0, total: 1 });
  });

  it("reports zero reach for a hidden category", () => {
    const reach = countChoiceReach(concepts, [], { hiddenTags: ["freizeit"] });
    expect(reach["freizeit"]).toEqual({ reach: 0, total: 1 });
  });

  it("never reports more reach than the cap", () => {
    const many = Array.from({ length: 12 }, (_, i) => concept(`c${i}`, `A${i}`, ["freizeit"], true));
    expect(countChoiceReach(many, [])["freizeit"]).toEqual({ reach: 8, total: 12 });
  });
});

describe("rankByChildChoice", () => {
  it("ranks only activities with real data", () => {
    const ranked = rankByChildChoice(
      [{ id: "a" }, { id: "b" }, { id: "c" }],
      [stat("b", 4, 0), stat("a", 1, 2)],
    );
    expect(ranked.map((r) => [r.id, r.childChoiceRank])).toEqual([
      ["b", 1],
      ["a", 2],
      ["c", null],
    ]);
  });
});

describe("resolveVetoSplice", () => {
  const items = [
    { id: "a", position: 0, startTime: "07:00", endTime: "07:30" },
    { id: "b", position: 1, startTime: "09:00", endTime: "09:30" },
    { id: "c", position: 2, startTime: "10:00", endTime: "10:30" },
  ];

  it("refuses a veto of an item that already ended (past stays untouched)", () => {
    expect(resolveVetoSplice(items, 8 * 60, "a")).toEqual({ allowed: false, insertPosition: 0 });
  });

  it("splices the substitute into the vetoed slot", () => {
    expect(resolveVetoSplice(items, 8 * 60, "b")).toEqual({ allowed: true, insertPosition: 1 });
  });

  it("refuses an unknown item", () => {
    expect(resolveVetoSplice(items, 0, "nope").allowed).toBe(false);
  });

  it("derives the end from the estimated duration when no end time exists", () => {
    const open = [{ id: "x", position: 0, startTime: "07:00", estimatedDurationMinutes: 30 }];
    expect(resolveVetoSplice(open, 8 * 60, "x").allowed).toBe(false);
    expect(resolveVetoSplice(open, 7 * 60, "x").allowed).toBe(true);
  });

  it("allows a veto of an untimed flexible item", () => {
    expect(resolveVetoSplice([{ id: "f", position: 4 }], 12 * 60, "f")).toEqual({
      allowed: true,
      insertPosition: 4,
    });
  });
});

describe("choiceCategoryLabel", () => {
  it("capitalises a simple tag", () => {
    expect(choiceCategoryLabel("freizeit")).toBe("Freizeit");
  });

  it("drops the connector when the tag is long", () => {
    expect(choiceCategoryLabel("regulation & safe spaces")).toBe("Regulation Safe");
  });

  it("keeps a two-word tag with the localised connector", () => {
    expect(choiceCategoryLabel("ruhe & pause", { andWord: "and", maxWords: 3 })).toBe("Ruhe and Pause");
  });

  it("normalises separators and never returns an empty label", () => {
    expect(choiceCategoryLabel("safe_space")).toBe("Safe Space");
    expect(choiceCategoryLabel("   ")).toBe("");
  });
});

describe("buildChoiceCategories allTags (Pro mode)", () => {
  const c = (id: string, tags: string[]) =>
    ({ id, conceptKey: id, label: id, tags, childChoiceMode: "free_choice" }) as never;
  it("puts an activity into every non-blocked tag", () => {
    const cats = buildChoiceCategories([c("a", ["spiel", "ruhe"])], [], { preselected: true, allTags: true });
    expect(cats.map((x) => x.tag).sort()).toEqual(["ruhe", "spiel"]);
  });
  it("keeps the first-tag-only rule without allTags", () => {
    const cats = buildChoiceCategories([c("a", ["spiel", "ruhe"])], [], { preselected: true });
    expect(cats.map((x) => x.tag)).toEqual(["spiel"]);
  });
});

describe("pro mode catalogue", () => {
  const list = [
    concept("a", "Zoo", ["freizeit", "ausflug"], true),
    concept("b", "Mathe", ["schule"], false, { childChoiceMode: "flexible" }),
    concept("c", "Zähne", ["bad"], true),
  ];
  it("shows every activity in every category, blocked ones included", () => {
    const cats = buildChoiceCategories(list, [], {
      allTags: true,
      includeBlocked: true,
      maxActivities: Infinity,
      maxCategories: Infinity,
    });
    expect(cats.map((c) => c.tag).sort()).toEqual(["ausflug", "bad", "freizeit", "schule"]);
  });
  it("keeps the child's filtered view without the option", () => {
    const cats = buildChoiceCategories(list, []);
    expect(cats.map((c) => c.tag)).not.toContain("schule");
    expect(cats.map((c) => c.tag)).not.toContain("ausflug");
  });
});
