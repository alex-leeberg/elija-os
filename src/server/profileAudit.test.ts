import { describe, expect, it } from "vitest";

import { buildProfileAuditRow } from "./profileAudit";

describe("buildProfileAuditRow", () => {
  it("marks a create when there is no previous row", () => {
    const row = buildProfileAuditRow({
      familyId: "f1",
      actorUserId: "u1",
      table: "child_profiles",
      entityId: "p1",
      before: null,
      after: { displayName: "Elija" },
    });
    expect(row.action).toBe("child_profile_created");
    expect(row.before).toBeNull();
    expect(row.after).toEqual({ displayName: "Elija" });
  });

  it("marks an update and keeps both snapshots", () => {
    const row = buildProfileAuditRow({
      familyId: "f1",
      actorUserId: "u1",
      table: "child_profiles",
      entityId: "p1",
      before: { triggers: "laute Räume" },
      after: { triggers: null },
    });
    expect(row.action).toBe("child_profile_updated");
    expect(row.before).toEqual({ triggers: "laute Räume" });
    expect(row.after).toEqual({ triggers: null });
  });

  it("uses the caregiver action name and drops emergency-contact PII", () => {
    const row = buildProfileAuditRow({
      familyId: "f1",
      actorUserId: null,
      table: "caregiver_profiles",
      entityId: null,
      before: { displayName: "Mama", emergencyContact: "+49 170 000" },
      after: { displayName: "Mama", emergency_contact_enc: "\\x00" },
    });
    expect(row.action).toBe("caregiver_profile_updated");
    expect(row.actor_user_id).toBeNull();
    expect(row.entity_id).toBeNull();
    expect(row.before).toEqual({ displayName: "Mama" });
    expect(row.after).toEqual({ displayName: "Mama" });
  });

  it("skips undefined and non-serialisable values", () => {
    const row = buildProfileAuditRow({
      familyId: "f1",
      actorUserId: "u1",
      table: "child_profiles",
      entityId: "p1",
      before: null,
      after: { a: undefined, b: () => 1, c: "keep" } as Record<string, unknown>,
    });
    expect(row.after).toEqual({ c: "keep" });
  });
});
