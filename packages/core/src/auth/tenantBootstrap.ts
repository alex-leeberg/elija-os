/**
 * Pure decision helpers for self-serve tenant bootstrap.
 *
 * A brand-new account (no membership, no invite) provisions its OWN family.
 * The root admin keeps the legacy default family name; everybody else gets a
 * name derived from their display name / email local part.
 */

export const DEFAULT_ADMIN_FAMILY_NAME = "Elija Familie";

export type BootstrapDecision =
  | { kind: "existing-membership" }
  | { kind: "join-invited"; familyId: string; role: "admin" | "caregiver" }
  | { kind: "self-serve" }
  | { kind: "refuse-known-member" };

export function decideBootstrap(input: {
  hasMembership: boolean;
  inviteFamilyId?: string | null;
  inviteRole?: string | null;
  /** The account already belonged to a living family (profile link or past role). */
  hasPriorFamily?: boolean;
}): BootstrapDecision {
  if (input.hasMembership) return { kind: "existing-membership" };
  if (input.inviteFamilyId) {
    return {
      kind: "join-invited",
      familyId: input.inviteFamilyId,
      role: input.inviteRole === "admin" ? "admin" : "caregiver",
    };
  }
  // Someone who was already part of a family must never silently get a new
  // empty one — that hid a parent's real family behind a phantom tenant.
  if (input.hasPriorFamily) return { kind: "refuse-known-member" };
  return { kind: "self-serve" };
}

/** Human-friendly family name for a freshly self-served tenant. */
export function deriveFamilyName(input: {
  email: string;
  displayName?: string | null;
  isRootAdmin?: boolean;
}): string {
  if (input.isRootAdmin) return DEFAULT_ADMIN_FAMILY_NAME;

  const display = (input.displayName ?? "").trim();
  const emailNormalized = input.email.trim().toLowerCase();
  const base =
    display && display !== emailNormalized
      ? display
      : titleize(emailNormalized.split("@")[0] ?? "");

  const cleaned = base.replace(/\s+/g, " ").trim().slice(0, 40);
  return cleaned ? `${cleaned} Family` : DEFAULT_ADMIN_FAMILY_NAME;
}

function titleize(raw: string): string {
  return raw
    .replace(/[._\-+]+/g, " ")
    .replace(/\d+/g, "")
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/* ------------------------------------------------------------------ */
/* Duplicate-tenant guard                                             */
/* ------------------------------------------------------------------ */

export type BootstrapFamilyRow = {
  id: string;
  created_at: string;
  is_deleted?: boolean | null;
  is_synthetic?: boolean | null;
};

export type BootstrapFamilyChoice = {
  /** The one family the account should be attached to (oldest usable row). */
  keep: BootstrapFamilyRow | null;
  /** Extra rows created by the same account — duplicates to neutralise. */
  duplicates: BootstrapFamilyRow[];
};

/**
 * Self-serve bootstrap once raced with itself: concurrent requests for the same
 * account each inserted a `families` row, so one household existed 4x and every
 * cron tick instrumented all of them.
 *
 * Given every non-deleted, non-synthetic family that this account created, the
 * OLDEST row wins deterministically (created_at, then id as tie-break) and the
 * rest are reported as duplicates. Callers reuse `keep` instead of inserting a
 * new row, and flag `duplicates` as synthetic so no cron work targets them.
 */
export function chooseBootstrapFamily(
  rows: readonly BootstrapFamilyRow[],
): BootstrapFamilyChoice {
  const usable = rows
    .filter((r) => r.is_deleted !== true && r.is_synthetic !== true)
    .slice()
    .sort((a, b) =>
      a.created_at === b.created_at
        ? a.id.localeCompare(b.id)
        : a.created_at < b.created_at
          ? -1
          : 1,
    );
  if (usable.length === 0) return { keep: null, duplicates: [] };
  return { keep: usable[0]!, duplicates: usable.slice(1) };
}
