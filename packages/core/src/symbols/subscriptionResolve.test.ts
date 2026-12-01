import { describe, expect, it } from "vitest";

import {
  canSubscribeToSet,
  chooseActiveSet,
  isSubscription,
  planSubscriptionMigration,
  resolveMatrix,
} from "./subscriptionResolve";

const ME = "family-me";
const OWNER = "family-owner";

describe("canSubscribeToSet", () => {
  it("allows own sets whatever the tier", () => {
    for (const visibility of ["official", "community", "private"] as const) {
      expect(canSubscribeToSet({ setId: "s", ownerFamilyId: ME, visibility }, ME)).toBe(true);
    }
  });

  it("allows shared foreign sets", () => {
    expect(
      canSubscribeToSet({ setId: "s", ownerFamilyId: OWNER, visibility: "official" }, ME),
    ).toBe(true);
    expect(
      canSubscribeToSet({ setId: "s", ownerFamilyId: OWNER, visibility: "community" }, ME),
    ).toBe(true);
  });

  it("refuses private, archived and deleted foreign sets", () => {
    expect(canSubscribeToSet({ setId: "s", ownerFamilyId: OWNER, visibility: "private" }, ME)).toBe(
      false,
    );
    expect(
      canSubscribeToSet(
        { setId: "s", ownerFamilyId: OWNER, visibility: "community", moderationState: "archived" },
        ME,
      ),
    ).toBe(false);
    expect(
      canSubscribeToSet(
        { setId: "s", ownerFamilyId: ME, visibility: "private", isDeleted: true },
        ME,
      ),
    ).toBe(false);
  });
});

describe("isSubscription", () => {
  it("is true only for foreign sets", () => {
    expect(isSubscription({ setId: "s", ownerFamilyId: OWNER, visibility: "official" }, ME)).toBe(
      true,
    );
    expect(isSubscription({ setId: "s", ownerFamilyId: ME, visibility: "official" }, ME)).toBe(
      false,
    );
  });
});

describe("chooseActiveSet", () => {
  const official = [
    { setId: "official-1", ownerFamilyId: OWNER, visibility: "official" as const },
    { setId: "official-2", ownerFamilyId: OWNER, visibility: "official" as const },
  ];

  it("keeps a usable active set untouched", () => {
    expect(
      chooseActiveSet({
        callerFamilyId: ME,
        activeSet: { setId: "community-a", ownerFamilyId: OWNER, visibility: "community" },
        officialSets: official,
      }),
    ).toEqual({ setId: "community-a", fellBack: false });
  });

  it("falls back to the first official theme when the subscription is withdrawn", () => {
    for (const withdrawn of [
      { moderationState: "archived" },
      { isDeleted: true },
      { visibility: "private" as const },
    ]) {
      expect(
        chooseActiveSet({
          callerFamilyId: ME,
          activeSet: {
            setId: "community-a",
            ownerFamilyId: OWNER,
            visibility: "community",
            ...withdrawn,
          },
          officialSets: official,
        }),
      ).toEqual({ setId: "official-1", fellBack: true });
    }
  });

  it("skips unusable official themes and reports nothing when none is left", () => {
    expect(
      chooseActiveSet({
        callerFamilyId: ME,
        activeSet: null,
        officialSets: [{ ...official[0], isDeleted: true }, official[1]],
      }),
    ).toEqual({ setId: "official-2", fellBack: true });
    expect(
      chooseActiveSet({ callerFamilyId: ME, activeSet: null, officialSets: [] }),
    ).toEqual({ setId: null, fellBack: false });
  });
});


describe("resolveMatrix", () => {
  const concepts = [
    { id: "c1", conceptKey: "zaehne-putzen" },
    { id: "c2", conceptKey: "garten-spielen" },
    { id: "c3", conceptKey: "eigene-idee" },
  ];

  it("uses own rows when the set is owned", () => {
    const resolved = resolveMatrix({
      concepts,
      ownAssetsByConceptId: new Map([["c1", "mine"]]),
    });
    expect(resolved.get("c1")).toEqual({ row: "mine", source: "own" });
    expect(resolved.has("c2")).toBe(false);
  });

  it("inherits owner artwork and lets an override win", () => {
    const resolved = resolveMatrix({
      concepts,
      ownAssetsByConceptId: new Map([["c1", "my-photo"]]),
      ownerAssetsByConceptKey: new Map([
        ["zaehne-putzen", "official-teeth"],
        ["garten-spielen", "official-garden"],
      ]),
    });
    expect(resolved.get("c1")).toEqual({ row: "my-photo", source: "override" });
    expect(resolved.get("c2")).toEqual({ row: "official-garden", source: "subscribed" });
    // A family-only activity that the theme never covered stays imageless.
    expect(resolved.has("c3")).toBe(false);
  });

  it("picks up artwork the owner adds later without any copy step", () => {
    const later = resolveMatrix({
      concepts,
      ownAssetsByConceptId: new Map(),
      ownerAssetsByConceptKey: new Map([["eigene-idee", "brand-new"]]),
    });
    expect(later.get("c3")).toEqual({ row: "brand-new", source: "subscribed" });
  });
});

describe("planSubscriptionMigration", () => {
  it("drops untouched copies and keeps edited ones", () => {
    const plan = planSubscriptionMigration([
      { assetId: "a1", storagePath: "p/1.jpg", originStoragePath: "p/1.jpg" },
      { assetId: "a2", storagePath: "mine/2.jpg", originStoragePath: "p/2.jpg" },
      { assetId: "a3", storagePath: "mine/3.jpg", originStoragePath: null },
    ]);
    expect(plan.drop).toEqual(["a1"]);
    expect(plan.keepAsOverride).toEqual(["a2", "a3"]);
  });

  it("never loses a row", () => {
    const rows = [
      { assetId: "a1", storagePath: "x", originStoragePath: "x" },
      { assetId: "a2", storagePath: "y", originStoragePath: "z" },
    ];
    const plan = planSubscriptionMigration(rows);
    expect(plan.drop.length + plan.keepAsOverride.length).toBe(rows.length);
  });
});

describe("resolveMatrix – picture beats pictogram across official themes", () => {
  const concepts = [{ id: "c1", conceptKey: "brush_teeth" }];

  it("uses another official theme when the active theme has no artwork", () => {
    const out = resolveMatrix<{ tag: string }>({
      concepts,
      ownAssetsByConceptId: new Map(),
      ownerAssetsByConceptKey: new Map(),
      fallbackAssetsByConceptKey: [
        new Map([["brush_teeth", { tag: "custom-theme" }]]),
        new Map([["brush_teeth", { tag: "klar" }]]),
      ],
    });
    expect(out.get("c1")).toEqual({ row: { tag: "custom-theme" }, source: "otherTheme" });
  });

  it("keeps the active theme and the family override ahead of the fallback", () => {
    const active = resolveMatrix<{ tag: string }>({
      concepts,
      ownAssetsByConceptId: new Map(),
      ownerAssetsByConceptKey: new Map([["brush_teeth", { tag: "active" }]]),
      fallbackAssetsByConceptKey: [new Map([["brush_teeth", { tag: "other" }]])],
    });
    expect(active.get("c1")).toEqual({ row: { tag: "active" }, source: "subscribed" });

    const own = resolveMatrix<{ tag: string }>({
      concepts,
      ownAssetsByConceptId: new Map([["c1", { tag: "mine" }]]),
      ownerAssetsByConceptKey: new Map([["brush_teeth", { tag: "active" }]]),
      fallbackAssetsByConceptKey: [new Map([["brush_teeth", { tag: "other" }]])],
    });
    expect(own.get("c1")).toEqual({ row: { tag: "mine" }, source: "override" });
  });

  it("leaves the activity without artwork when no theme has a picture", () => {
    const out = resolveMatrix<{ tag: string }>({
      concepts,
      ownAssetsByConceptId: new Map(),
      ownerAssetsByConceptKey: new Map(),
      fallbackAssetsByConceptKey: [new Map()],
    });
    expect(out.has("c1")).toBe(false);
  });
});
