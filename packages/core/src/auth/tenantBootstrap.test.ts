import { describe, expect, it } from "vitest";

import {
  DEFAULT_ADMIN_FAMILY_NAME,
  chooseBootstrapFamily,
  decideBootstrap,
  deriveFamilyName,
} from "./tenantBootstrap";

describe("decideBootstrap", () => {
  it("leaves existing members untouched", () => {
    expect(decideBootstrap({ hasMembership: true })).toEqual({ kind: "existing-membership" });
  });

  it("joins an invited family with the invited role", () => {
    expect(
      decideBootstrap({ hasMembership: false, inviteFamilyId: "f1", inviteRole: "admin" }),
    ).toEqual({ kind: "join-invited", familyId: "f1", role: "admin" });
  });

  it("downgrades unknown invite roles to caregiver", () => {
    expect(
      decideBootstrap({ hasMembership: false, inviteFamilyId: "f1", inviteRole: "viewer" }),
    ).toEqual({ kind: "join-invited", familyId: "f1", role: "caregiver" });
  });

  it("self-serves a brand new account", () => {
    expect(decideBootstrap({ hasMembership: false })).toEqual({ kind: "self-serve" });
  });
});

describe("deriveFamilyName", () => {
  it("keeps the legacy name for the root admin", () => {
    expect(deriveFamilyName({ email: "a@b.com", isRootAdmin: true })).toBe(
      DEFAULT_ADMIN_FAMILY_NAME,
    );
  });

  it("uses the display name when present", () => {
    expect(deriveFamilyName({ email: "jane@x.com", displayName: "Jane Doe" })).toBe(
      "Jane Doe Family",
    );
  });

  it("falls back to a titleized email local part", () => {
    expect(deriveFamilyName({ email: "jane.doe99@x.com" })).toBe("Jane Doe Family");
  });

  it("ignores a display name that is just the email", () => {
    expect(deriveFamilyName({ email: "sam@x.com", displayName: "sam@x.com" })).toBe("Sam Family");
  });

  it("falls back to the default when nothing usable remains", () => {
    expect(deriveFamilyName({ email: "123@x.com" })).toBe(DEFAULT_ADMIN_FAMILY_NAME);
  });
});

describe("chooseBootstrapFamily", () => {
  const row = (id: string, created_at: string, extra: Record<string, unknown> = {}) => ({
    id,
    created_at,
    ...extra,
  });

  it("returns nothing when the account created no usable family", () => {
    expect(chooseBootstrapFamily([])).toEqual({ keep: null, duplicates: [] });
  });

  it("keeps the single family untouched", () => {
    const only = row("a", "2026-01-01T00:00:00Z");
    expect(chooseBootstrapFamily([only])).toEqual({ keep: only, duplicates: [] });
  });

  it("REGRESSION: a raced bootstrap keeps the oldest row and reports the rest", () => {
    const first = row("b", "2026-07-30T11:51:00.808Z");
    const second = row("c", "2026-07-30T11:51:00.830Z");
    const third = row("a", "2026-07-30T11:51:00.841Z");
    const choice = chooseBootstrapFamily([third, second, first]);
    expect(choice.keep).toBe(first);
    expect(choice.duplicates.map((r) => r.id)).toEqual(["c", "a"]);
  });

  it("breaks identical timestamps deterministically by id", () => {
    const a = row("a", "2026-07-30T11:51:00.000Z");
    const b = row("b", "2026-07-30T11:51:00.000Z");
    expect(chooseBootstrapFamily([b, a]).keep).toBe(a);
    expect(chooseBootstrapFamily([a, b]).keep).toBe(a);
  });

  it("ignores deleted and synthetic rows entirely", () => {
    const good = row("g", "2026-02-01T00:00:00Z");
    const choice = chooseBootstrapFamily([
      row("d", "2026-01-01T00:00:00Z", { is_deleted: true }),
      row("s", "2026-01-02T00:00:00Z", { is_synthetic: true }),
      good,
    ]);
    expect(choice.keep).toBe(good);
    expect(choice.duplicates).toEqual([]);
  });
});

describe("decideBootstrap prior family guard", () => {
  it("REGRESSION: a former member without an invite is refused, not given a new family", () => {
    expect(decideBootstrap({ hasMembership: false, hasPriorFamily: true })).toEqual({ kind: "refuse-known-member" });
  });
  it("an invite still wins for a former member", () => {
    expect(decideBootstrap({ hasMembership: false, hasPriorFamily: true, inviteFamilyId: "f", inviteRole: "admin" }).kind).toBe("join-invited");
  });
});
