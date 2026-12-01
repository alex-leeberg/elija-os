/**
 * Shared audit-row builder for profile upserts (child + caregiver).
 *
 * The 2026-09-02 data loss was unrecoverable from the database alone because
 * no `before`/`after` snapshot existed. Every profile write now records one.
 * Pure and side-effect free so the shape is unit-testable without Postgres.
 *
 * Only plain, JSON-safe values are kept, and known secret-ish columns are
 * dropped so the audit trail never becomes a second copy of encrypted PII.
 */

const REDACTED_KEYS = new Set([
  "emergencyContact",
  "emergency_contact",
  "emergencyContactEnc",
  "emergency_contact_enc",
]);

export type ProfileAuditInput = {
  familyId: string;
  actorUserId: string | null;
  table: "child_profiles" | "caregiver_profiles";
  entityId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
};

export type ProfileAuditRow = {
  family_id: string;
  actor_user_id: string | null;
  action: string;
  entity_table: string;
  entity_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
};

function sanitize(row: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!row) return null;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (REDACTED_KEYS.has(key)) continue;
    if (value === undefined) continue;
    if (typeof value === "function" || typeof value === "symbol") continue;
    out[key] = value;
  }
  return out;
}

/** `before === null` means the row was created, otherwise it was updated. */
export function buildProfileAuditRow(input: ProfileAuditInput): ProfileAuditRow {
  const kind = input.table === "child_profiles" ? "child_profile" : "caregiver_profile";
  return {
    family_id: input.familyId,
    actor_user_id: input.actorUserId ?? null,
    action: `${kind}_${input.before ? "updated" : "created"}`,
    entity_table: input.table,
    entity_id: input.entityId ?? null,
    before: sanitize(input.before),
    after: sanitize(input.after),
  };
}
