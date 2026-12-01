import { describe, expect, it } from "vitest";
import { canSwitchTenant, resolveActiveMembership } from "./activeFamily";

const A = { family_id: "fam-a", role: "admin" };
const B = { family_id: "fam-b", role: "caregiver" };

describe("resolveActiveMembership", () => {
  it("returns null without memberships", () => {
    expect(resolveActiveMembership([], "fam-a")).toBeNull();
  });

  it("honours the active preference when the membership exists", () => {
    expect(resolveActiveMembership([A, B], "fam-b")).toEqual(B);
  });

  it("falls back to the first membership when the preference is unset", () => {
    expect(resolveActiveMembership([A, B], null)).toEqual(A);
  });

  it("falls back when the preference points at a revoked tenant", () => {
    expect(resolveActiveMembership([A, B], "fam-gone")).toEqual(A);
  });
});

describe("canSwitchTenant", () => {
  it("is false for a single tenant", () => {
    expect(canSwitchTenant([A, { family_id: "fam-a", role: "caregiver" }])).toBe(false);
  });
  it("is true across tenants", () => {
    expect(canSwitchTenant([A, B])).toBe(true);
  });
});

describe("resolveActiveMembership content fallback", () => {
  const P = { family_id: "phantom", role: "admin" };
  const R = { family_id: "real", role: "admin" };
  it("prefers the family with planned items over an older empty shell", () => {
    expect(resolveActiveMembership([P, R], null, new Map([["phantom", 0], ["real", 8502]]))).toEqual(R);
  });
  it("still honours a valid active preference", () => {
    expect(resolveActiveMembership([P, R], "phantom", new Map([["real", 9]]))).toEqual(P);
  });
});
