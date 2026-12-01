import { describe, expect, it } from "vitest";

import {
  FOUNDER_EMAILS,
  isFounderEmail,
  mayManageTenant,
  mayUseFounderTools,
  resolveRoleTier,
} from "./roleTiers";

describe("resolveRoleTier", () => {
  it("promotes only the hardcoded founder email", () => {
    expect(
      resolveRoleTier({ email: FOUNDER_EMAILS[0], isFamilyCreator: false, familyRole: "caregiver" }),
    ).toBe("founder");
  });

  it("is case- and whitespace-insensitive for the founder email", () => {
    expect(isFounderEmail("  ALEX@Leeberg-Group.com ")).toBe(true);
    expect(isFounderEmail("alex@leeberg-group.com.evil.tld")).toBe(false);
    expect(isFounderEmail(null)).toBe(false);
    expect(isFounderEmail("")).toBe(false);
  });

  it("REGRESSION: a self-serve paying customer is a tenant owner, never a founder", () => {
    const tier = resolveRoleTier({
      email: "new.customer@example.com",
      isFamilyCreator: true,
      familyRole: "admin",
    });
    expect(tier).toBe("family_super_admin");
    expect(mayUseFounderTools(tier)).toBe(false);
    expect(mayManageTenant(tier)).toBe(true);
  });

  it("treats invited family members as members", () => {
    const tier = resolveRoleTier({
      email: "grandma@example.com",
      isFamilyCreator: false,
      familyRole: "caregiver",
    });
    expect(tier).toBe("member");
    expect(mayManageTenant(tier)).toBe(false);
    expect(mayUseFounderTools(tier)).toBe(false);
  });

  it("does not promote a non-creator admin to tenant owner", () => {
    expect(
      resolveRoleTier({ email: "co.admin@example.com", isFamilyCreator: false, familyRole: "admin" }),
    ).toBe("member");
  });

  it("does not demote the founder inside someone else's family", () => {
    const tier = resolveRoleTier({
      email: FOUNDER_EMAILS[0],
      isFamilyCreator: false,
      familyRole: "caregiver",
    });
    expect(tier).toBe("founder");
    expect(mayUseFounderTools(tier)).toBe(true);
    expect(mayManageTenant(tier)).toBe(true);
  });

  it("supports an injected founder list", () => {
    expect(
      resolveRoleTier(
        { email: "second.founder@example.com", isFamilyCreator: false, familyRole: "admin" },
        ["second.founder@example.com"],
      ),
    ).toBe("founder");
  });
});
