import { describe, expect, it } from "vitest";

import {
  isGhostTenant,
  isGoldenTenantName,
  tenantDisplayLabel,
} from "./tenantLabels";

describe("tenantDisplayLabel", () => {
  it("renders golden tenants with human names", () => {
    expect(tenantDisplayLabel("__DEMO_MASTER__")).toBe("Demo Master");
    expect(tenantDisplayLabel("__ONBOARDING_TEMPLATE__")).toBe("Onboarding Template");
    expect(tenantDisplayLabel("__PUBLIC_DEMO_SANDBOX__")).toBe("Demo Sandbox");
  });

  it("anchors the PO's private family with a bear", () => {
    expect(tenantDisplayLabel("Leeberg")).toBe("Leeberg");
  });

  it("title-cases unknown machine names instead of shouting", () => {
    expect(tenantDisplayLabel("__SOME_OTHER_TENANT__")).toBe("Some Other Tenant");
  });

  it("never renders an empty label", () => {
    expect(tenantDisplayLabel("  ")).toBe("Unnamed family");
    expect(tenantDisplayLabel(null)).toBe("Unnamed family");
  });
});

describe("isGoldenTenantName", () => {
  it("recognises the curated tenants", () => {
    expect(isGoldenTenantName("__DEMO_MASTER__")).toBe(true);
    expect(isGoldenTenantName("Leeberg")).toBe(false);
  });
});

describe("isGhostTenant", () => {
  const base = { familyId: "f1", name: "Leeberg", isActive: false, plannedItemCount: 0, childCount: 0 };

  it("hides an empty, inactive, non-golden tenant", () => {
    expect(isGhostTenant(base)).toBe(true);
  });

  it("never hides the active tenant", () => {
    expect(isGhostTenant({ ...base, isActive: true })).toBe(false);
  });

  it("never hides a golden tenant, even when empty", () => {
    expect(isGhostTenant({ ...base, name: "__ONBOARDING_TEMPLATE__" })).toBe(false);
  });

  it("keeps tenants that hold real content", () => {
    expect(isGhostTenant({ ...base, plannedItemCount: 4 })).toBe(false);
    expect(isGhostTenant({ ...base, childCount: 1 })).toBe(false);
  });
});
