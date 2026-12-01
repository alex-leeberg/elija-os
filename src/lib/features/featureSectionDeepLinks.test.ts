import { describe, expect, it } from "vitest";

import { FEATURE_HUB_ORDER } from "@elija-os/core/features/featureCatalog";

import {
  featureDemoDestination,
  featureDemoHref,
  isFeatureDemoHubSlug,
  missingFeatureDemoDestinations,
  resolveFeatureDemoHandoff,
} from "./featureSectionDeepLinks";

describe("feature section demo links", () => {
  it("covers every feature hub except the intentionally cross-cutting admin section", () => {
    expect(missingFeatureDemoDestinations()).toEqual([]);
    expect(FEATURE_HUB_ORDER.filter((slug) => featureDemoDestination(slug) === null)).toEqual([
      "hub-admin",
    ]);
  });

  it("uses canonical plan routes instead of legacy redirects", () => {
    expect(featureDemoDestination("hub-symbols")?.route).toBe("/admin/plan");
    expect(featureDemoDestination("hub-templates")?.route).toBe("/admin/plan/templates");
    expect(featureDemoDestination("hub-queue")?.route).toBe("/admin/plan/day");
    expect(featureDemoDestination("hub-bear")?.route).toBe("/admin/live");
  });

  it("accepts only allowlisted hub slugs and builds a German-first entry URL", () => {
    expect(isFeatureDemoHubSlug("hub-live")).toBe(true);
    expect(isFeatureDemoHubSlug("hub-admin")).toBe(false);
    expect(isFeatureDemoHubSlug("/admin/live")).toBe(false);
    expect(featureDemoHref("hub-live", "de")).toBe("/?demo_hub=hub-live");
    expect(featureDemoHref("hub-live", "en")).toBe("/?demo_hub=hub-live&lang=en");
  });

  it("hands an allowed deep link to its canonical route after the welcome gate", () => {
    expect(resolveFeatureDemoHandoff("hub-brain", "/admin/live")).toEqual({
      destination: { hubSlug: "hub-brain", route: "/admin/brain" },
      route: "/admin/brain",
    });
    expect(resolveFeatureDemoHandoff(undefined, "/admin/live")).toEqual({
      destination: null,
      route: "/admin/live",
    });
  });
});