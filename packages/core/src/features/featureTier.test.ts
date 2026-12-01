import { describe, expect, it } from "vitest";

import { compareVersions, groupChangelog, latestReleaseVersion, onlyMainFeatures, sortReleasesDesc } from "./featureTier";

describe("feature tiers", () => {
  it("keeps internal and update cards out of the main list", () => {
    const rows = [
      { slug: "a", tier: "major" as const },
      { slug: "b", tier: "update" as const },
      { slug: "c", tier: "internal" as const },
      { slug: "d", tier: null },
    ];
    expect(onlyMainFeatures(rows).map((r) => r.slug)).toEqual(["a", "d"]);
  });
});

describe("release versions", () => {
  it("sorts 1.10 above 1.9", () => {
    expect(compareVersions("1.10", "1.9")).toBeGreaterThan(0);
    expect(sortReleasesDesc([{ version: "1.9" }, { version: "1.10" }, { version: "1.2" }]).map((r) => r.version)).toEqual([
      "1.10",
      "1.9",
      "1.2",
    ]);
  });

  it("reports the newest release as the app version", () => {
    expect(latestReleaseVersion([{ version: "1.1" }, { version: "1.2" }])).toBe("1.2");
    expect(latestReleaseVersion([])).toBeNull();
  });

  it("files only update cards under their release", () => {
    const grouped = groupChangelog(
      [{ version: "1.1" }, { version: "1.2" }],
      [
        { slug: "x", tier: "update" as const, releaseVersion: "1.2" },
        { slug: "y", tier: "major" as const, releaseVersion: "1.2" },
        { slug: "z", tier: "update" as const, releaseVersion: "1.1" },
      ],
    );
    expect(grouped.map((g) => [g.version, g.features.map((f) => f.slug)])).toEqual([
      ["1.2", ["x"]],
      ["1.1", ["z"]],
    ]);
  });
});

import { FEATURE_CATALOG, MAIN_FEATURE_SLUGS, featureCatalogRows } from "./featureCatalog";

describe("catalog tiers", () => {
  it("every main slug exists in the catalog", () => {
    const slugs = new Set(FEATURE_CATALOG.map((e) => e.slug));
    for (const slug of MAIN_FEATURE_SLUGS) expect(slugs.has(slug)).toBe(true);
  });
  it("founder tools never return to the catalog", () => {
    const slugs = FEATURE_CATALOG.map((e) => e.slug);
    for (const s of ["service-postfach-alle-mails", "startseite-und-demo", "seiten-direkt-kuratieren", "social-vorschauen-automatisch-pflegen", "features-mit-quellen-und-demo-wegen"]) {
      expect(slugs).not.toContain(s);
    }
  });
  it("update rows always carry a release, main rows never", () => {
    for (const row of featureCatalogRows()) {
      if (row.tier === "update") expect(row.releaseVersion).toMatch(/^\d+\.\d+/);
      else expect(row.releaseVersion).toBeNull();
    }
  });
});
