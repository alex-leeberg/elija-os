import { describe, expect, it } from "vitest";

import { projectSetForCommunity, resolveInstallMapping } from "./publishProjection";

const asset = (over: Partial<Parameters<typeof projectSetForCommunity>[0][number]> = {}) => ({
  assetId: "a1",
  conceptKey: "dinner",
  label: "Abendessen",
  storagePath: "fam/symbols/set/dinner.webp",
  altText: "Abendessen",
  contentType: "ai_based" as const,
  ...over,
});

describe("projectSetForCommunity", () => {
  it("shares only canonical concepts", () => {
    const result = projectSetForCommunity(
      [
        asset(),
        asset({ assetId: "a2", conceptKey: "augsburg-krankenhaus", label: "Augsburg Krankenhaus" }),
      ],
      ["dinner", "car-ride"],
    );

    expect(result.shared.map((s) => s.conceptKey)).toEqual(["dinner"]);
    expect(result.withheld).toEqual([
      {
        assetId: "a2",
        conceptKey: "augsburg-krankenhaus",
        label: "Augsburg Krankenhaus",
        reason: "not-canonical",
      },
    ]);
  });

  it("never leaks private labels into the shared payload", () => {
    const result = projectSetForCommunity([asset()], ["dinner"]);
    expect(Object.keys(result.shared[0])).toEqual(["assetId", "conceptKey", "storagePath", "altText"]);
    expect(JSON.stringify(result.shared)).not.toContain("label");
  });

  it("withholds personal photos even when the concept is canonical", () => {
    const result = projectSetForCommunity(
      [asset({ contentType: "personal_photo" })],
      ["dinner"],
    );
    expect(result.shared).toEqual([]);
    expect(result.withheld[0].reason).toBe("personal-photo");
  });

  it("accepts a Set of registry keys", () => {
    const result = projectSetForCommunity([asset()], new Set(["dinner"]));
    expect(result.shared).toHaveLength(1);
  });

  it("handles an empty set", () => {
    expect(projectSetForCommunity([], ["dinner"])).toEqual({ shared: [], withheld: [] });
  });
});

describe("resolveInstallMapping", () => {
  it("binds shared assets to the caller's own concept ids", () => {
    const shared = projectSetForCommunity([asset()], ["dinner"]).shared;
    expect(
      resolveInstallMapping(shared, [
        { id: "own-dinner", conceptKey: "dinner" },
        { id: "own-bath", conceptKey: "bathing" },
      ]),
    ).toEqual([
      { activityConceptId: "own-dinner", storagePath: "fam/symbols/set/dinner.webp", altText: "Abendessen" },
    ]);
  });

  it("drops keys the caller does not have", () => {
    const shared = projectSetForCommunity([asset()], ["dinner"]).shared;
    expect(resolveInstallMapping(shared, [{ id: "own-bath", conceptKey: "bathing" }])).toEqual([]);
  });
});
