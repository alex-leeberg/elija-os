/**
 * roleTiers.ts — the single source of truth for Elija OS's three privilege
 * tiers. Pure (no DB, no env) so the rule is unit-testable and identical on
 * server and client.
 *
 * The bug this fixes: `isSuperAdmin` used to mean BOTH "owns this tenant" and
 * "is the developer". Because self-serve signup stamps `families.created_by`
 * with the new user's id, every paying customer was implicitly promoted to
 * founder and saw Dev-Grant / CMS / Publish-Demo tools.
 *
 *   founder            → system level. Dev bypass, CMS, public-demo publishing.
 *   family_super_admin → tenant level. Billing, refunds, members, settings.
 *   member             → regular family member. No billing, no tenant admin.
 */

/** System-level operators. Email-based on purpose: no DB row can grant this. */
export const FOUNDER_EMAILS: readonly string[] = ["alex@leeberg-group.com"];

export type RoleTier = "founder" | "family_super_admin" | "member";

export type RoleTierInput = {
  /** Auth email of the requesting user (any casing / whitespace). */
  email: string | null | undefined;
  /** True when `families.created_by === userId` for the active tenant. */
  isFamilyCreator: boolean;
  /** Family-scoped role from `user_roles`. */
  familyRole: string | null | undefined;
};

function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

export function isFounderEmail(
  email: string | null | undefined,
  founderEmails: readonly string[] = FOUNDER_EMAILS,
): boolean {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  return founderEmails.some((candidate) => normalizeEmail(candidate) === normalized);
}

export function resolveRoleTier(
  input: RoleTierInput,
  founderEmails: readonly string[] = FOUNDER_EMAILS,
): RoleTier {
  if (isFounderEmail(input.email, founderEmails)) return "founder";
  if (input.isFamilyCreator && input.familyRole === "admin") return "family_super_admin";
  return "member";
}

/** Founder-only capabilities. Never granted by tenant ownership. */
export function mayUseFounderTools(tier: RoleTier): boolean {
  return tier === "founder";
}

/** Tenant-owner capabilities (billing, refund, invites). Founders qualify too. */
export function mayManageTenant(tier: RoleTier): boolean {
  return tier === "founder" || tier === "family_super_admin";
}
